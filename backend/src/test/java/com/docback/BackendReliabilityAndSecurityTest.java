package com.docback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.Profile;
import com.docback.exception.StorageException;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.ProfileRepository;
import com.docback.service.BackupArchiveService;
import com.docback.service.StorageQuotaService;
import com.docback.service.StorageService;
import com.docback.service.SupabaseAuthAdminService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class BackendReliabilityAndSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ProfileRepository profileRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private DocumentRepository documentRepository;

    @Autowired
    private BackupRecordRepository backupRecordRepository;

    @Autowired
    private StorageQuotaService storageQuotaService;

    @Autowired
    private BackupArchiveService backupArchiveService;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private StorageService storageService;

    @MockitoBean
    private SupabaseAuthAdminService supabaseAuthAdminService;

    private UUID userA;
    private UUID userB;
    private UUID userACatId;
    private UUID userBCatId;

    @BeforeEach
    void setUpUsers() {
        userA = UUID.randomUUID();
        userB = UUID.randomUUID();

        Profile pa = new Profile();
        pa.setId(userA);
        pa.setFullName("Alpha User");
        pa.setEmail("alpha@docback.edu");
        pa.setStorageQuotaBytes(100L);
        profileRepository.save(pa);

        Profile pb = new Profile();
        pb.setId(userB);
        pb.setFullName("Beta User");
        pb.setEmail("beta@docback.edu");
        pb.setStorageQuotaBytes(100L);
        profileRepository.save(pb);

        Category ca = new Category();
        ca.setUserId(userA);
        ca.setName("Academic");
        ca.setSlug("academic");
        ca.setSystem(true);
        userACatId = categoryRepository.save(ca).getId();

        Category cb = new Category();
        cb.setUserId(userB);
        cb.setName("Academic");
        cb.setSlug("academic");
        cb.setSystem(true);
        userBCatId = categoryRepository.save(cb).getId();
    }

    @Test
    void slowStorageUploadsDoNotHoldDbConnectionsOrBlockConcurrentReads() throws Exception {
        CountDownLatch uploadEntered = new CountDownLatch(2);
        CountDownLatch releaseUploads = new CountDownLatch(1);

        doAnswer(inv -> {
            uploadEntered.countDown();
            releaseUploads.await(5, TimeUnit.SECONDS);
            return null;
        }).when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());

        ExecutorService pool = Executors.newFixedThreadPool(3);
        try {
            byte[] pdf = "%PDF-1.7\n12345678901234567890".getBytes(StandardCharsets.US_ASCII); // 29 bytes
            Callable<Integer> uploadTask1 = () -> mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "u1.pdf", "application/pdf", pdf))
                            .param("title", "Doc One")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andReturn()
                    .getResponse()
                    .getStatus();
            Callable<Integer> uploadTask2 = () -> mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "u2.pdf", "application/pdf", pdf))
                            .param("title", "Doc Two")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andReturn()
                    .getResponse()
                    .getStatus();

            Future<Integer> f1 = pool.submit(uploadTask1);
            Future<Integer> f2 = pool.submit(uploadTask2);

            assertThat(uploadEntered.await(5, TimeUnit.SECONDS)).isTrue();
            assertThat(storageQuotaService.getInFlightReservedBytes(userA)).isEqualTo(pdf.length * 2L);

            // Reads succeed immediately while both slow uploads wait on external Storage HTTP
            mockMvc.perform(get("/api/documents").with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/folders").with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/categories").with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isOk());
            mockMvc.perform(get("/api/tags").with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isOk());

            releaseUploads.countDown();
            assertThat(f1.get(5, TimeUnit.SECONDS)).isEqualTo(201);
            assertThat(f2.get(5, TimeUnit.SECONDS)).isEqualTo(201);
            assertThat(storageQuotaService.getInFlightReservedBytes(userA)).isZero();
        } finally {
            releaseUploads.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void concurrentUploadsEnforceQuotaAtomicallyReleaseFailuresAndIsolateUsers() throws Exception {
        // 60-byte valid PDF -> quota is 100 bytes -> two simultaneous uploads must NEVER both commit
        byte[] sixtyBytePdf = ("%PDF-1.7\n" + "A".repeat(51)).getBytes(StandardCharsets.US_ASCII);
        assertThat(sixtyBytePdf.length).isEqualTo(60);

        CountDownLatch firstStartedUpload = new CountDownLatch(1);
        CountDownLatch finishUpload = new CountDownLatch(1);

        doAnswer(inv -> {
            firstStartedUpload.countDown();
            finishUpload.await(5, TimeUnit.SECONDS);
            return null;
        }).when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            Future<Integer> f1 = pool.submit(() -> mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "one.pdf", "application/pdf", sixtyBytePdf))
                            .param("title", "Upload One")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andReturn()
                    .getResponse()
                    .getStatus());

            assertThat(firstStartedUpload.await(5, TimeUnit.SECONDS)).isTrue();

            // Second upload arrives while first is mid-Storage HTTP: must be rejected 400 cleanly
            int secondStatus = mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "two.pdf", "application/pdf", sixtyBytePdf))
                            .param("title", "Upload Two")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andReturn()
                    .getResponse()
                    .getStatus();
            assertThat(secondStatus).isEqualTo(400);

            // User B's separate 60-byte quota is completely unaffected by User A's active reservation
            finishUpload.countDown();
            assertThat(f1.get(5, TimeUnit.SECONDS)).isEqualTo(201);
            assertThat(documentRepository.sumFileSizeBytesByUserId(userA)).isEqualTo(60L);
            assertThat(storageQuotaService.getInFlightReservedBytes(userA)).isZero();

            doNothing().when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());
            mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "beta.pdf", "application/pdf", sixtyBytePdf))
                            .param("title", "Beta Doc")
                            .param("categoryId", userBCatId.toString())
                            .with(jwt().jwt(j -> j.subject(userB.toString()))))
                    .andExpect(status().isCreated());

            // Upload exactly at remaining User A quota (40 bytes: 60 + 40 == 100) must succeed
            byte[] fortyBytePdf = ("%PDF-1.7\n" + "B".repeat(31)).getBytes(StandardCharsets.US_ASCII);
            assertThat(fortyBytePdf.length).isEqualTo(40);
            MvcResult exactFitRes = mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "exact.pdf", "application/pdf", fortyBytePdf))
                            .param("title", "Exact Quota Doc")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isCreated())
                    .andReturn();
            String exactDocId = objectMapper.readTree(exactFitRes.getResponse().getContentAsString()).get("id").asText();
            assertThat(documentRepository.sumFileSizeBytesByUserId(userA)).isEqualTo(100L);

            // Deleting exactDoc releases 40 bytes cleanly; simulated Storage failure also releases reservation
            mockMvc.perform(delete("/api/documents/" + exactDocId)
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isNoContent());
            assertThat(documentRepository.sumFileSizeBytesByUserId(userA)).isEqualTo(60L);

            doThrow(new StorageException("Simulated upload failure"))
                    .when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());
            mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "fail.pdf", "application/pdf", fortyBytePdf))
                            .param("title", "Failed Storage")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isBadGateway());
            assertThat(storageQuotaService.getInFlightReservedBytes(userA)).isZero();

            // Retry after Storage recovers succeeds within 40-byte remaining quota
            doNothing().when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());
            mockMvc.perform(multipart("/api/documents")
                            .file(new MockMultipartFile("file", "retry.pdf", "application/pdf", fortyBytePdf))
                            .param("title", "Retry Doc")
                            .param("categoryId", userACatId.toString())
                            .with(jwt().jwt(j -> j.subject(userA.toString()))))
                    .andExpect(status().isCreated());
            assertThat(documentRepository.sumFileSizeBytesByUserId(userA)).isEqualTo(100L);
        } finally {
            finishUpload.countDown();
            pool.shutdownNow();
        }
    }

    @Test
    void restoreEnforcesChecksumIntegrityAndStorageQuotaWithoutTouchingBackupsCount() throws Exception {
        byte[] payload = ("%PDF-1.7\n" + "Q".repeat(60)).getBytes(StandardCharsets.US_ASCII); // 69 bytes

        UUID archivedDocId = UUID.randomUUID();
        Document archivedDoc = new Document();
        archivedDoc.setId(archivedDocId);
        archivedDoc.setUserId(userA);
        archivedDoc.setCategoryId(userACatId);
        archivedDoc.setTitle("Archived 69B");
        archivedDoc.setFileName("archived.pdf");
        archivedDoc.setFileType("PDF");
        archivedDoc.setMimeType("application/pdf");
        archivedDoc.setFileSizeBytes(payload.length);
        archivedDoc.setUploadedAt(OffsetDateTime.now(ZoneOffset.UTC));

        Category catEntity = categoryRepository.findByIdAndUserId(userACatId, userA).orElseThrow();
        byte[] validZip = backupArchiveService.createArchive(
                userA, "Integrity ZIP", List.of(), List.of(catEntity), List.of(archivedDoc), Map.of(archivedDocId, payload));

        // 1. Corrupt entry bytes inside ZIP without updating manifest checksum -> restore rejected with 400
        String entryPath = "files/" + archivedDocId + "_archived.pdf";
        byte[] modifiedZip = rewriteEntry(validZip, entryPath, ("%PDF-1.7\n" + "Z".repeat(60)).getBytes(StandardCharsets.US_ASCII));
        mockMvc.perform(multipart("/api/backups/restore")
                        .file(new MockMultipartFile("file", "tampered.zip", "application/zip", modifiedZip))
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("checksum")));

        // 2. Upload a 50-byte live file so only 50 bytes remain -> restore 69-byte ZIP must fail quota check
        byte[] fiftyBytes = ("%PDF-1.7\n" + "L".repeat(41)).getBytes(StandardCharsets.US_ASCII);
        mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "live.pdf", "application/pdf", fiftyBytes))
                        .param("title", "Live File")
                        .param("categoryId", userACatId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated());

        mockMvc.perform(multipart("/api/backups/restore")
                        .file(new MockMultipartFile("file", "overquota.zip", "application/zip", validZip))
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("quota")));
        verify(storageService, never()).uploadObject(eq("documents"), anyString(), eq("application/pdf"), eq(payload));
    }

    @Test
    void deletesBackupSafelyWithOwnershipCheckPartialFailureRecoveryAndIdempotentRetry() throws Exception {
        byte[] pdfBytes = "%PDF-1.7\nDeleteMe".getBytes(StandardCharsets.US_ASCII);
        mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "del.pdf", "application/pdf", pdfBytes))
                        .param("title", "Delete Snapshot File")
                        .param("categoryId", userACatId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated());

        when(storageService.downloadObject(eq("documents"), anyString())).thenReturn(pdfBytes);
        MvcResult backupRes = mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Disposable Snapshot"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String backupId = objectMapper.readTree(backupRes.getResponse().getContentAsString()).get("id").asText();
        UUID backupUuid = UUID.fromString(backupId);

        // User B cannot delete User A's backup
        mockMvc.perform(delete("/api/backups/" + backupId)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());
        assertThat(backupRecordRepository.findByIdAndUserId(backupUuid, userA)).isPresent();

        // Simulate Storage outage during backup deletion -> 502 and DB record retained for safe retry
        doThrow(new StorageException("Backup bucket offline"))
                .when(storageService).deleteObject(eq("backups"), anyString());
        mockMvc.perform(delete("/api/backups/" + backupId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadGateway());
        assertThat(backupRecordRepository.findByIdAndUserId(backupUuid, userA)).isPresent();

        // Storage recovers -> DELETE succeeds with 204 and clears DB record cleanly
        AtomicInteger deleteCount = new AtomicInteger(0);
        doAnswer(inv -> {
            deleteCount.incrementAndGet();
            return null;
        }).when(storageService).deleteObject(eq("backups"), anyString());

        mockMvc.perform(delete("/api/backups/" + backupId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());
        assertThat(deleteCount.get()).isEqualTo(1);
        assertThat(backupRecordRepository.findByIdAndUserId(backupUuid, userA)).isEmpty();

        // Subsequent delete returns 404 cleanly
        mockMvc.perform(delete("/api/backups/" + backupId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNotFound());
    }

    private byte[] rewriteEntry(byte[] zipBytes, String targetEntry, byte[] replacementBytes) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipInputStream zis = new ZipInputStream(new ByteArrayInputStream(zipBytes), StandardCharsets.UTF_8);
             ZipOutputStream zos = new ZipOutputStream(out, StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                byte[] bytes = targetEntry.equals(entry.getName()) ? replacementBytes : zis.readAllBytes();
                zos.putNextEntry(new ZipEntry(entry.getName()));
                zos.write(bytes);
                zos.closeEntry();
            }
        }
        return out.toByteArray();
    }
}
