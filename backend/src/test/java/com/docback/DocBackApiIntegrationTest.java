package com.docback;

import static org.hamcrest.Matchers.hasSize;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.docback.entity.Category;
import com.docback.entity.Profile;
import com.docback.exception.StorageException;
import com.docback.repository.CategoryRepository;
import com.docback.repository.ProfileRepository;
import com.docback.service.StorageService;
import com.docback.service.SupabaseAuthAdminService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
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
class DocBackApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private ProfileRepository profileRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private StorageService storageService;

    @MockitoBean
    private SupabaseAuthAdminService supabaseAuthAdminService;

    private UUID userA;
    private UUID userB;
    private UUID userACategoryId;

    @BeforeEach
    void setUpUsers() {
        userA = UUID.randomUUID();
        userB = UUID.randomUUID();

        Profile profileA = new Profile();
        profileA.setId(userA);
        profileA.setFullName("Student Alpha");
        profileA.setEmail("alpha@northbridge.edu");
        profileRepository.save(profileA);

        Profile profileB = new Profile();
        profileB.setId(userB);
        profileB.setFullName("Student Beta");
        profileB.setEmail("beta@northbridge.edu");
        profileRepository.save(profileB);

        Category acadA = new Category();
        acadA.setUserId(userA);
        acadA.setName("Academic");
        acadA.setSlug("academic");
        acadA.setSystem(true);
        userACategoryId = categoryRepository.save(acadA).getId();

        Category acadB = new Category();
        acadB.setUserId(userB);
        acadB.setName("Academic");
        acadB.setSlug("academic");
        acadB.setSystem(true);
        categoryRepository.save(acadB);

        Category othersA = new Category();
        othersA.setUserId(userA);
        othersA.setName("Others");
        othersA.setSlug("others");
        othersA.setSystem(true);
        categoryRepository.save(othersA);
    }

    @Test
    void healthIsPublicAndProtectedEndpointsRequireToken() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));

        mockMvc.perform(get("/api/documents"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/profile"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void enforcesOwnershipIsolationAcrossDocumentsFoldersDownloadsAndReminders() throws Exception {
        // User A creates folder
        MvcResult folderRes = mockMvc.perform(post("/api/folders")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Semester 1","description":"Grades","color":"blue"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String folderId = objectMapper.readTree(folderRes.getResponse().getContentAsString()).get("id").asText();

        // Duplicate folder rejected
        mockMvc.perform(post("/api/folders")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"semester 1","color":"teal"}
                                """))
                .andExpect(status().isConflict());

        // User B cannot modify or delete User A's folder
        mockMvc.perform(patch("/api/folders/" + folderId)
                        .with(jwt().jwt(j -> j.subject(userB.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Hijacked"}
                                """))
                .andExpect(status().isNotFound());

        mockMvc.perform(delete("/api/folders/" + folderId)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // User A uploads PDF document
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file", "marksheet.pdf", "application/pdf",
                "%PDF-1.7\nMarksheet".getBytes(StandardCharsets.US_ASCII));

        MvcResult docRes = mockMvc.perform(multipart("/api/documents")
                        .file(pdfFile)
                        .param("title", "Semester 1 Marksheet")
                        .param("categoryId", userACategoryId.toString())
                        .param("folderId", folderId)
                        .param("issueDate", "2026-06-01")
                        .param("expiryDate", "2028-06-01")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Semester 1 Marksheet"))
                .andReturn();

        String docId = objectMapper.readTree(docRes.getResponse().getContentAsString()).get("id").asText();

        // User B cannot list, view, download, or delete User A's document
        mockMvc.perform(get("/api/documents")
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));

        mockMvc.perform(get("/api/documents/" + docId)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/documents/" + docId + "/download")
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // User A gets signed download URL
        when(storageService.createSignedDownloadUrl(eq("documents"), anyString(), anyInt()))
                .thenReturn(new StorageService.SignedUrlResult(
                        "http://127.0.0.1:54321/storage/v1/object/sign/documents/token",
                        OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(120)));

        mockMvc.perform(post("/api/documents/" + docId + "/download")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fileName").value("marksheet.pdf"));

        // User A creates reminder & completes it
        MvcResult remRes = mockMvc.perform(post("/api/reminders")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "title":"Verify Transcript",
                                  "reminderType":"Exam & Academic",
                                  "dueAt":"2026-12-20T10:00:00Z",
                                  "documentId":"%s"
                                }
                                """.formatted(docId)))
                .andExpect(status().isCreated())
                .andReturn();
        String remId = objectMapper.readTree(remRes.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(patch("/api/reminders/" + remId)
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"completed":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completed").value(true));

        // Activity logs recorded for User A
        mockMvc.perform(get("/api/activity")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").isNumber());
    }

    @Test
    void rejectsInvalidMimeTypeAndInvalidDatesAndDuplicateCategory() throws Exception {
        // Invalid MIME content
        MockMultipartFile badPdf = new MockMultipartFile(
                "file", "bad.pdf", "application/pdf",
                "plain text pretending to be pdf".getBytes(StandardCharsets.UTF_8));

        mockMvc.perform(multipart("/api/documents")
                        .file(badPdf)
                        .param("title", "Fake PDF")
                        .param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());

        // Invalid dates (expiry < issue)
        MockMultipartFile goodPdf = new MockMultipartFile(
                "file", "ok.pdf", "application/pdf",
                "%PDF-1.7\nOK".getBytes(StandardCharsets.US_ASCII));

        mockMvc.perform(multipart("/api/documents")
                        .file(goodPdf)
                        .param("title", "Bad Dates Doc")
                        .param("categoryId", userACategoryId.toString())
                        .param("issueDate", "2026-12-01")
                        .param("expiryDate", "2026-01-01")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());

        // Duplicate category name
        mockMvc.perform(post("/api/categories")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"academic"}
                                """))
                .andExpect(status().isConflict());
    }

    @Test
    void profileUpdateIgnoresQuotaEscalationAndBackupFailureDoesNotFakeSuccess() throws Exception {
        mockMvc.perform(put("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName":"Aarav Mehta",
                                  "educationLevel":"Undergraduate",
                                  "institution":"Northbridge Institute",
                                  "academicYear":"Year 2"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.storageQuotaBytes").value(104857600L));

        // Simulate storage failure during backup creation -> must return 502 and record failed status
        doThrow(new StorageException("Storage offline"))
                .when(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());

        mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Nightly Snapshot"}
                                """))
                .andExpect(status().isBadGateway());

        MvcResult listRes = mockMvc.perform(get("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode arr = objectMapper.readTree(listRes.getResponse().getContentAsString());
        org.assertj.core.api.Assertions.assertThat(arr.get(0).get("status").asText()).isEqualTo("failed");

        verify(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());
    }

    @Test
    void createsBackupGeneratesSignedDownloadValidatesRestoreAndBlocksCrossUserAccess() throws Exception {
        // Upload one document first
        MockMultipartFile pdfFile = new MockMultipartFile(
                "file", "id-card.pdf", "application/pdf",
                "%PDF-1.7\nStudentID".getBytes(StandardCharsets.US_ASCII));

        mockMvc.perform(multipart("/api/documents")
                        .file(pdfFile)
                        .param("title", "Student ID Card")
                        .param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated());

        // Mock document download + capture uploaded ZIP bytes for backup creation & validation
        when(storageService.downloadObject(eq("documents"), anyString()))
                .thenReturn("%PDF-1.7\nStudentID".getBytes(StandardCharsets.US_ASCII));
        final byte[][] capturedZip = new byte[1][];
        org.mockito.Mockito.doAnswer(invocation -> {
            capturedZip[0] = invocation.getArgument(3, byte[].class);
            return null;
        }).when(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());

        MvcResult backupRes = mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Semester Backup 2026"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("completed"))
                .andExpect(jsonPath("$.documentCount").value(1))
                .andReturn();

        String backupId = objectMapper.readTree(backupRes.getResponse().getContentAsString()).get("id").asText();

        // User B cannot download or validate User A's backup
        mockMvc.perform(post("/api/backups/" + backupId + "/download")
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/backups/" + backupId + "/validate-restore")
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // User A obtains signed download URL
        when(storageService.createSignedDownloadUrl(eq("backups"), anyString(), anyInt()))
                .thenReturn(new StorageService.SignedUrlResult(
                        "http://127.0.0.1:54321/storage/v1/object/sign/backups/token",
                        OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(120)));

        mockMvc.perform(post("/api/backups/" + backupId + "/download")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fileName").value("semester-backup-2026.zip"))
                .andExpect(jsonPath("$.signedUrl").value("http://127.0.0.1:54321/storage/v1/object/sign/backups/token"));

        // User A validates restore archive integrity
        when(storageService.downloadObject(eq("backups"), anyString())).thenReturn(capturedZip[0]);

        mockMvc.perform(post("/api/backups/" + backupId + "/validate-restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.valid").value(true))
                .andExpect(jsonPath("$.fileCount").value(1));
    }

    @Test
    void restoresDeletedDocumentsFoldersAndCategoriesWithConflictHandlingAndOwnershipChecks() throws Exception {
        // Create custom category + nested folders (Parent -> Child) + PDF document
        MvcResult catRes = mockMvc.perform(post("/api/categories")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Exchange Abroad","description":"Study abroad papers"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String customCatId = objectMapper.readTree(catRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult parentFolderRes = mockMvc.perform(post("/api/folders")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"2026 Applications","color":"teal"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String parentFolderId = objectMapper.readTree(parentFolderRes.getResponse().getContentAsString()).get("id").asText();

        MvcResult childFolderRes = mockMvc.perform(post("/api/folders")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Visa Docs","color":"indigo","parentFolderId":"%s"}
                                """.formatted(parentFolderId)))
                .andExpect(status().isCreated())
                .andReturn();
        String childFolderId = objectMapper.readTree(childFolderRes.getResponse().getContentAsString()).get("id").asText();

        byte[] pdfBytes = "%PDF-1.7\nExchangeLetter".getBytes(StandardCharsets.US_ASCII);
        MockMultipartFile pdfFile = new MockMultipartFile("file", "offer.pdf", "application/pdf", pdfBytes);

        MvcResult docRes = mockMvc.perform(multipart("/api/documents")
                        .file(pdfFile)
                        .param("title", "Exchange Offer Letter")
                        .param("categoryId", customCatId)
                        .param("folderId", childFolderId)
                        .param("issueDate", "2026-07-01")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated())
                .andReturn();
        String docId = objectMapper.readTree(docRes.getResponse().getContentAsString()).get("id").asText();

        // Capture backup ZIP containing category, nested folders, and document
        when(storageService.downloadObject(eq("documents"), anyString())).thenReturn(pdfBytes);
        final byte[][] capturedZip = new byte[1][];
        doAnswer(inv -> {
            capturedZip[0] = inv.getArgument(3, byte[].class);
            return null;
        }).when(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());

        MvcResult backupRes = mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Full Restore Test"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String backupId = objectMapper.readTree(backupRes.getResponse().getContentAsString()).get("id").asText();

        // User A deletes document and folders cleanly (simulating accidental loss)
        mockMvc.perform(delete("/api/documents/" + docId).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/folders/" + childFolderId).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/folders/" + parentFolderId).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());

        // Unauthorized & cross-user restore checks
        mockMvc.perform(post("/api/backups/" + backupId + "/restore"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // User A restores cleanly -> nested folders + document restored; existing categories reused (skipped)
        when(storageService.downloadObject(eq("backups"), anyString())).thenReturn(capturedZip[0]);

        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documentsRestored").value(1))
                .andExpect(jsonPath("$.documentsSkipped").value(0))
                .andExpect(jsonPath("$.foldersRestored").value(2))
                .andExpect(jsonPath("$.categoriesSkipped").value(3));

        // Verify restored document exists under User A with preserved metadata & folder hierarchy
        mockMvc.perform(get("/api/documents")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].title").value("Exchange Offer Letter"))
                .andExpect(jsonPath("$.items[0].categoryName").value("Exchange Abroad"))
                .andExpect(jsonPath("$.items[0].folderName").value("Visa Docs"));

        // Verify restored backup remains downloadable & validatable (Requirement 12)
        when(storageService.createSignedDownloadUrl(eq("backups"), anyString(), anyInt()))
                .thenReturn(new StorageService.SignedUrlResult(
                        "http://127.0.0.1:54321/storage/v1/object/sign/backups/restored",
                        OffsetDateTime.now(ZoneOffset.UTC).plusSeconds(120)));
        mockMvc.perform(post("/api/backups/" + backupId + "/download")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk());

        // Second restore with default SKIP never overwrites or duplicates existing records
        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documentsRestored").value(0))
                .andExpect(jsonPath("$.documentsSkipped").value(1));

        // Strict FAIL mode rejects duplicate conflict cleanly with 409 Conflict
        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"onConflict":"FAIL"}
                                """))
                .andExpect(status().isConflict());

        // Multipart ZIP upload restore rejects User B with 400 (cross-user archive check)
        MockMultipartFile userAZipPart = new MockMultipartFile(
                "file", "userA-backup.zip", "application/zip", capturedZip[0]);
        mockMvc.perform(multipart("/api/backups/restore")
                        .file(userAZipPart)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void rollsBackStorageAndDatabaseOnPartialRestoreUploadFailure() throws Exception {
        byte[] pdfBytes = "%PDF-1.7\nRollbackTest".getBytes(StandardCharsets.US_ASCII);
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00};

        MockMultipartFile f1 = new MockMultipartFile("file", "first.pdf", "application/pdf", pdfBytes);
        MockMultipartFile f2 = new MockMultipartFile("file", "second.png", "image/png", pngBytes);

        MvcResult r1 = mockMvc.perform(multipart("/api/documents")
                        .file(f1).param("title", "First Doc").param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated()).andReturn();
        MvcResult r2 = mockMvc.perform(multipart("/api/documents")
                        .file(f2).param("title", "Second Doc").param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated()).andReturn();

        String id1 = objectMapper.readTree(r1.getResponse().getContentAsString()).get("id").asText();
        String id2 = objectMapper.readTree(r2.getResponse().getContentAsString()).get("id").asText();

        when(storageService.downloadObject(eq("documents"), anyString())).thenAnswer(inv -> {
            String path = inv.getArgument(1, String.class);
            return path.endsWith(".png") ? pngBytes : pdfBytes;
        });
        final byte[][] capturedZip = new byte[1][];
        doAnswer(inv -> {
            capturedZip[0] = inv.getArgument(3, byte[].class);
            return null;
        }).when(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());

        MvcResult backupRes = mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Partial Failure Snapshot"}
                                """))
                .andExpect(status().isCreated()).andReturn();
        String backupId = objectMapper.readTree(backupRes.getResponse().getContentAsString()).get("id").asText();

        // Delete both documents and restore
        mockMvc.perform(delete("/api/documents/" + id1).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/documents/" + id2).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());

        // Simulate Storage succeeding on upload #1 and throwing StorageException on upload #2
        when(storageService.downloadObject(eq("backups"), anyString())).thenReturn(capturedZip[0]);
        final int[] uploadCounter = {0};
        doAnswer(inv -> {
            uploadCounter[0]++;
            if (uploadCounter[0] == 2) {
                throw new StorageException("Simulated transient storage outage on file 2");
            }
            return null;
        }).when(storageService).uploadObject(eq("documents"), anyString(), anyString(), any());

        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadGateway());

        // Verify upload #1 was rolled back (deleted) and DB has 0 restored documents
        verify(storageService, atLeastOnce()).deleteObject(eq("documents"), anyString());
        mockMvc.perform(get("/api/documents").with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(0)));

        // Verify tampered ZIP payload (plain text pretending to be PDF) is rejected before DB/storage writes
        byte[] fakePdfZip = buildTamperedSingleDocZip(userA, userACategoryId, "fake.pdf", "plain text spoof".getBytes(StandardCharsets.UTF_8));
        MockMultipartFile badZipPart = new MockMultipartFile("file", "tampered.zip", "application/zip", fakePdfZip);
        mockMvc.perform(multipart("/api/backups/restore")
                        .file(badZipPart)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());
        verify(storageService, times(4)).uploadObject(eq("documents"), anyString(), anyString(), any());
    }

    @Test
    void tagCrudDocumentAssociationFilteringAndBackupRestoreCompatibility() throws Exception {
        // 1. Create tags & reject case-insensitive duplicates
        MvcResult tag1Res = mockMvc.perform(post("/api/tags")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Scholarships","color":"blue"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Scholarships"))
                .andExpect(jsonPath("$.color").value("blue"))
                .andReturn();
        String tag1Id = objectMapper.readTree(tag1Res.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/tags")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"scholarships","color":"teal"}
                                """))
                .andExpect(status().isConflict());

        MvcResult tag2Res = mockMvc.perform(post("/api/tags")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Fall 2026","color":"teal"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String tag2Id = objectMapper.readTree(tag2Res.getResponse().getContentAsString()).get("id").asText();

        // Update tag name & color
        mockMvc.perform(patch("/api/tags/" + tag2Id)
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Fall 2026 Verified","color":"amber"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Fall 2026 Verified"))
                .andExpect(jsonPath("$.color").value("amber"));

        // 2. Upload two documents (doc1 with tagIds on upload; doc2 untagged then tagged via API)
        byte[] pdfBytes = "%PDF-1.7\nScholarship Award Letter".getBytes(StandardCharsets.US_ASCII);
        MvcResult doc1Res = mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "award.pdf", "application/pdf", pdfBytes))
                        .param("title", "Merit Scholarship Award")
                        .param("categoryId", userACategoryId.toString())
                        .param("tagIds", tag1Id)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.tags", hasSize(1)))
                .andExpect(jsonPath("$.tags[0].name").value("Scholarships"))
                .andReturn();
        String doc1Id = objectMapper.readTree(doc1Res.getResponse().getContentAsString()).get("id").asText();

        MvcResult doc2Res = mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "transcript.pdf", "application/pdf", pdfBytes))
                        .param("title", "Official Transcript")
                        .param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated())
                .andReturn();
        String doc2Id = objectMapper.readTree(doc2Res.getResponse().getContentAsString()).get("id").asText();

        mockMvc.perform(post("/api/documents/" + doc2Id + "/tags/" + tag2Id)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags", hasSize(1)));

        // Cross-user tag & association protections
        mockMvc.perform(patch("/api/tags/" + tag1Id)
                        .with(jwt().jwt(j -> j.subject(userB.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Hijacked"}
                                """))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/tags/" + tag1Id)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/documents/" + doc1Id + "/tags/" + tag2Id)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // 3. Filter documents by tagId
        mockMvc.perform(get("/api/documents").param("tagId", tag1Id)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].id").value(doc1Id));

        // Replace tags with both, then detach tag2 from doc1
        mockMvc.perform(put("/api/documents/" + doc1Id + "/tags")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"tagIds":["%s","%s"]}
                                """.formatted(tag1Id, tag2Id)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags", hasSize(2)));
        mockMvc.perform(delete("/api/documents/" + doc1Id + "/tags/" + tag2Id)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tags", hasSize(1)));

        // 4. Backup & restore preserving tags (restoring deleted tag1, keeping existing tag2)
        when(storageService.downloadObject(eq("documents"), anyString())).thenReturn(pdfBytes);
        final byte[][] capturedZip = new byte[1][];
        doAnswer(inv -> {
            capturedZip[0] = inv.getArgument(3, byte[].class);
            return null;
        }).when(storageService).uploadObject(eq("backups"), anyString(), eq("application/zip"), any());

        MvcResult backupRes = mockMvc.perform(post("/api/backups")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Tagged Archive"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String backupId = objectMapper.readTree(backupRes.getResponse().getContentAsString()).get("id").asText();

        // Delete doc1 AND tag1 ("Scholarships"), keep tag2 ("Fall 2026 Verified")
        mockMvc.perform(delete("/api/documents/" + doc1Id).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());
        mockMvc.perform(delete("/api/tags/" + tag1Id).with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());

        when(storageService.downloadObject(eq("backups"), anyString())).thenReturn(capturedZip[0]);
        mockMvc.perform(post("/api/backups/" + backupId + "/restore")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"onConflict":"SKIP"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.documentsRestored").value(1))
                .andExpect(jsonPath("$.documentsSkipped").value(1))
                .andExpect(jsonPath("$.tagsRestored").value(1))
                .andExpect(jsonPath("$.tagsSkipped").value(1));

        // Verify restored doc1 has restored tag "Scholarships" (with newly allocated ID)
        MvcResult restoredTagsRes = mockMvc.perform(get("/api/tags").with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andReturn();
        JsonNode restoredTags = objectMapper.readTree(restoredTagsRes.getResponse().getContentAsString());
        String restoredScholarshipsId = null;
        for (JsonNode t : restoredTags) {
            if ("Scholarships".equals(t.get("name").asText())) {
                restoredScholarshipsId = t.get("id").asText();
            }
        }
        org.assertj.core.api.Assertions.assertThat(restoredScholarshipsId).isNotBlank();

        mockMvc.perform(get("/api/documents").param("tagId", restoredScholarshipsId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(1)))
                .andExpect(jsonPath("$.items[0].tags[0].name").value("Scholarships"));
    }

    @Test
    void customCategoryDeleteReassignsDocumentsToOthersAndProtectsSystemCategories() throws Exception {
        // Cannot delete system category
        mockMvc.perform(delete("/api/categories/" + userACategoryId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());

        // Create custom category and upload a document into it
        MvcResult customRes = mockMvc.perform(post("/api/categories")
                        .with(jwt().jwt(j -> j.subject(userA.toString())))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Research Lab","description":"Wet-lab records"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        String customCatId = objectMapper.readTree(customRes.getResponse().getContentAsString()).get("id").asText();

        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        MvcResult docRes = mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "lab-note.png", "image/png", pngBytes))
                        .param("title", "Gel Image")
                        .param("categoryId", customCatId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.categoryName").value("Research Lab"))
                .andReturn();
        String docId = objectMapper.readTree(docRes.getResponse().getContentAsString()).get("id").asText();

        // User B cannot delete User A's custom category
        mockMvc.perform(delete("/api/categories/" + customCatId)
                        .with(jwt().jwt(j -> j.subject(userB.toString()))))
                .andExpect(status().isNotFound());

        // User A deletes custom category -> 204 and document is safely moved to "Others"
        mockMvc.perform(delete("/api/categories/" + customCatId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/documents/" + docId)
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryName").value("Others"));
    }

    @Test
    void rejectsMaliciousScriptPolyglotUploadsAndRestores() throws Exception {
        byte[] polyglotPdf = "%PDF-1.7<script>alert(1)</script>".getBytes(StandardCharsets.US_ASCII);
        mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "polyglot.pdf", "application/pdf", polyglotPdf))
                        .param("title", "Polyglot PDF")
                        .param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());

        byte[] polyglotZip = buildTamperedSingleDocZip(userA, userACategoryId, "polyglot.pdf", polyglotPdf);
        mockMvc.perform(multipart("/api/backups/restore")
                        .file(new MockMultipartFile("file", "polyglot-backup.zip", "application/zip", polyglotZip))
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void readinessEndpointChecksDatabaseAndUploadEnforcesStorageQuotaAndSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/health/ready")
                        .header("X-Request-Id", "audit-req-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.database").value("UP"))
                .andExpect(header().string("X-Request-Id", "audit-req-01"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'"))
                .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"));

        // Lower User A's quota to 10 bytes and verify upload of 16-byte PDF is rejected before touching Storage
        Profile profileA = profileRepository.findById(userA).orElseThrow();
        profileA.setStorageQuotaBytes(10L);
        profileRepository.save(profileA);

        byte[] pdfBytes = "%PDF-1.7\nOverQuota".getBytes(StandardCharsets.US_ASCII);
        mockMvc.perform(multipart("/api/documents")
                        .file(new MockMultipartFile("file", "over-quota.pdf", "application/pdf", pdfBytes))
                        .param("title", "Over Quota File")
                        .param("categoryId", userACategoryId.toString())
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isBadRequest());
        verify(storageService, org.mockito.Mockito.never()).uploadObject(eq("documents"), anyString(), anyString(), any());
    }

    private byte[] buildTamperedSingleDocZip(UUID ownerId, UUID catId, String fileName, byte[] spoofBytes) throws Exception {
        UUID docId = UUID.randomUUID();
        String entryPath = "files/" + docId + "_" + fileName;
        String checksumSha256 = java.util.HexFormat.of().formatHex(
                java.security.MessageDigest.getInstance("SHA-256").digest(spoofBytes));
        String manifestJson = """
                {
                  "manifestVersion": "1.0",
                  "userId": "%s",
                  "backupName": "Tampered",
                  "folders": [],
                  "categories": [],
                  "documents": [
                    {
                      "id": "%s",
                      "title": "Tampered PDF",
                      "fileName": "%s",
                      "fileType": "PDF",
                      "mimeType": "application/pdf",
                      "fileSizeBytes": %d,
                      "checksumSha256": "%s",
                      "categoryId": "%s",
                      "archiveEntryPath": "%s"
                    }
                  ]
                }
                """.formatted(ownerId, docId, fileName, spoofBytes.length, checksumSha256, catId, entryPath);
        java.io.ByteArrayOutputStream baos = new java.io.ByteArrayOutputStream();
        try (java.util.zip.ZipOutputStream zos = new java.util.zip.ZipOutputStream(baos)) {
            zos.putNextEntry(new java.util.zip.ZipEntry("manifest.json"));
            zos.write(manifestJson.getBytes(StandardCharsets.UTF_8));
            zos.closeEntry();
            zos.putNextEntry(new java.util.zip.ZipEntry(entryPath));
            zos.write(spoofBytes);
            zos.closeEntry();
        }
        return baos.toByteArray();
    }
}
