package com.docback;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.docback.entity.ActivityLog;
import com.docback.entity.BackupRecord;
import com.docback.entity.Category;
import com.docback.entity.Document;
import com.docback.entity.DocumentTag;
import com.docback.entity.DocumentTagId;
import com.docback.entity.Folder;
import com.docback.entity.Profile;
import com.docback.entity.Reminder;
import com.docback.entity.Tag;
import com.docback.exception.AccountDeletionException;
import com.docback.exception.StorageException;
import com.docback.repository.ActivityLogRepository;
import com.docback.repository.BackupRecordRepository;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.FolderRepository;
import com.docback.repository.ProfileRepository;
import com.docback.repository.ReminderRepository;
import com.docback.repository.TagRepository;
import com.docback.service.StorageService;
import com.docback.service.SupabaseAuthAdminService;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AccountDeletionIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ProfileRepository profileRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private FolderRepository folderRepository;

    @Autowired
    private TagRepository tagRepository;

    @Autowired
    private DocumentRepository documentRepository;

    @Autowired
    private DocumentTagRepository documentTagRepository;

    @Autowired
    private ReminderRepository reminderRepository;

    @Autowired
    private BackupRecordRepository backupRecordRepository;

    @Autowired
    private ActivityLogRepository activityLogRepository;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private StorageService storageService;

    @MockitoBean
    private SupabaseAuthAdminService supabaseAuthAdminService;

    private UUID userA;
    private UUID userB;
    private String userADocPath;
    private String userABackupPath;
    private String userBDocPath;
    private String userBBackupPath;

    @BeforeEach
    void setUpFixtures() {
        userA = UUID.randomUUID();
        userB = UUID.randomUUID();

        seedCompleteUserWorkspace(userA, "alpha@northbridge.edu", true);
        seedCompleteUserWorkspace(userB, "beta@northbridge.edu", false);
    }

    private void seedCompleteUserWorkspace(UUID userId, String email, boolean isUserA) {
        Profile profile = new Profile();
        profile.setId(userId);
        profile.setFullName(isUserA ? "Student Alpha" : "Student Beta");
        profile.setEmail(email);
        profileRepository.save(profile);

        Category cat = new Category();
        cat.setUserId(userId);
        cat.setName("Academic");
        cat.setSlug("academic");
        cat.setSystem(true);
        UUID categoryId = categoryRepository.save(cat).getId();

        Folder parentFolder = new Folder();
        parentFolder.setUserId(userId);
        parentFolder.setName("Semester 1");
        UUID parentFolderId = folderRepository.save(parentFolder).getId();

        Folder childFolder = new Folder();
        childFolder.setUserId(userId);
        childFolder.setParentFolderId(parentFolderId);
        childFolder.setName("Transcripts");
        UUID childFolderId = folderRepository.save(childFolder).getId();

        Tag tag = new Tag();
        tag.setUserId(userId);
        tag.setName("Verified");
        tag.setColor("teal");
        UUID tagId = tagRepository.save(tag).getId();

        String docPath = userId + "/" + UUID.randomUUID() + "/transcript.pdf";
        Document doc = new Document();
        doc.setUserId(userId);
        doc.setCategoryId(categoryId);
        doc.setFolderId(childFolderId);
        doc.setTitle("Official Transcript");
        doc.setFileName("transcript.pdf");
        doc.setFileType("PDF");
        doc.setMimeType("application/pdf");
        doc.setFileSizeBytes(2048);
        doc.setStorageBucket("documents");
        doc.setStoragePath(docPath);
        UUID docId = documentRepository.save(doc).getId();

        DocumentTag dt = new DocumentTag();
        dt.setId(new DocumentTagId(docId, tagId));
        dt.setUserId(userId);
        documentTagRepository.save(dt);

        Reminder reminder = new Reminder();
        reminder.setUserId(userId);
        reminder.setDocumentId(docId);
        reminder.setTitle("Renew ID card");
        reminder.setReminderType("Document Renewal");
        reminder.setDueAt(OffsetDateTime.now(ZoneOffset.UTC).plusDays(7));
        reminderRepository.save(reminder);

        String backupPath = userId + "/" + UUID.randomUUID() + "/backup.zip";
        BackupRecord backup = new BackupRecord();
        backup.setUserId(userId);
        backup.setName("Archive 1");
        backup.setStatus("completed");
        backup.setDocumentCount(1);
        backup.setFolderCount(2);
        backup.setTotalSizeBytes(4096);
        backup.setStorageBucket("backups");
        backup.setStoragePath(backupPath);
        backup.setCompletedAt(OffsetDateTime.now(ZoneOffset.UTC));
        backupRecordRepository.save(backup);

        // Also seed a failed backup with null storagePath to ensure null paths are handled safely
        BackupRecord failedBackup = new BackupRecord();
        failedBackup.setUserId(userId);
        failedBackup.setName("Failed Archive");
        failedBackup.setStatus("failed");
        failedBackup.setStorageBucket("backups");
        failedBackup.setStoragePath(null);
        backupRecordRepository.save(failedBackup);

        ActivityLog log = new ActivityLog();
        log.setUserId(userId);
        log.setEntityType("document");
        log.setEntityId(docId);
        log.setAction("document.uploaded");
        log.setMetadata(Map.of("title", "Official Transcript"));
        activityLogRepository.save(log);

        if (isUserA) {
            userADocPath = docPath;
            userABackupPath = backupPath;
        } else {
            userBDocPath = docPath;
            userBBackupPath = backupPath;
        }
    }

    @Test
    void rejectsUnauthenticatedDeleteProfileRequest() throws Exception {
        mockMvc.perform(delete("/api/profile"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));

        verify(storageService, never()).deleteObject(any(), any());
        verify(supabaseAuthAdminService, never()).deleteUser(any());
        assertThat(profileRepository.findById(userA)).isPresent();
    }

    @Test
    void deletesOnlyJwtAuthenticatedUserAcrossAllBucketsAndTablesLeavingOtherUsersIntact() throws Exception {
        // Attempt to spoof target userId via query param and JSON body; backend must ignore both
        String spoofBody = "{\"userId\":\"" + userB + "\",\"id\":\"" + userB + "\"}";

        mockMvc.perform(delete("/api/profile?userId=" + userB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(spoofBody)
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("email", "alpha@northbridge.edu")
                                .claim("amr", freshAmr("password")))))
                .andExpect(status().isNoContent());

        // Storage cleanup strictly targeted User A's files
        verify(storageService).deleteObject("documents", userADocPath);
        verify(storageService).deleteObject("backups", userABackupPath);
        verify(storageService, never()).deleteObject("documents", userBDocPath);
        verify(storageService, never()).deleteObject("backups", userBBackupPath);

        // Supabase Auth Admin delete targeted User A only
        verify(supabaseAuthAdminService).deleteUser(userA);
        verify(supabaseAuthAdminService, never()).deleteUser(userB);

        // All 9 User A tables cleared
        assertThat(profileRepository.findById(userA)).isEmpty();
        assertThat(categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userA)).isEmpty();
        assertThat(folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userA)).isEmpty();
        assertThat(tagRepository.findAllByUserIdOrderByNameAsc(userA)).isEmpty();
        assertThat(documentRepository.findAllByUserIdOrderByUploadedAtDesc(userA)).isEmpty();
        assertThat(documentTagRepository.findAllByUserId(userA)).isEmpty();
        assertThat(reminderRepository.findAllByUserIdOrderByDueAtAsc(userA)).isEmpty();
        assertThat(backupRecordRepository.findAllByUserIdOrderByCreatedAtDesc(userA)).isEmpty();
        assertThat(activityLogRepository.findAllByUserIdOrderByCreatedAtDesc(userA, PageRequest.of(0, 20))).isEmpty();

        // User B remains completely intact across all tables
        assertThat(profileRepository.findById(userB)).isPresent();
        assertThat(categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userB)).hasSize(1);
        assertThat(folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userB)).hasSize(2);
        assertThat(tagRepository.findAllByUserIdOrderByNameAsc(userB)).hasSize(1);
        assertThat(documentRepository.findAllByUserIdOrderByUploadedAtDesc(userB)).hasSize(1);
        assertThat(documentTagRepository.findAllByUserId(userB)).hasSize(1);
        assertThat(reminderRepository.findAllByUserIdOrderByDueAtAsc(userB)).hasSize(1);
        assertThat(backupRecordRepository.findAllByUserIdOrderByCreatedAtDesc(userB)).hasSize(2);
        assertThat(activityLogRepository.findAllByUserIdOrderByCreatedAtDesc(userB, PageRequest.of(0, 20))).hasSize(1);
    }

    @Test
    void abortsWithoutDeletingAuthOrDatabaseWhenStorageDeletionFailsAndSucceedsOnRetry() throws Exception {
        doThrow(new StorageException("Transient storage timeout"))
                .when(storageService).deleteObject("backups", userABackupPath);

        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()).claim("amr", freshAmr("password")))))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value("Failed to delete 1 file(s) from private storage. Your account was not deleted; please retry."));

        // Auth user and DB records were preserved so retry can succeed cleanly
        verify(supabaseAuthAdminService, never()).deleteUser(any());
        assertThat(profileRepository.findById(userA)).isPresent();
        assertThat(documentRepository.findAllByUserIdOrderByUploadedAtDesc(userA)).hasSize(1);
        assertThat(backupRecordRepository.findAllByUserIdOrderByCreatedAtDesc(userA)).hasSize(2);

        // Retry when storage recovers (document object returns 404/204 idempotently, backup now deletes)
        doNothing().when(storageService).deleteObject("backups", userABackupPath);

        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()).claim("amr", freshAmr("password")))))
                .andExpect(status().isNoContent());

        verify(storageService, times(2)).deleteObject("documents", userADocPath);
        verify(storageService, times(2)).deleteObject("backups", userABackupPath);
        verify(supabaseAuthAdminService, times(1)).deleteUser(userA);
        assertThat(profileRepository.findById(userA)).isEmpty();
        assertThat(documentRepository.findAllByUserIdOrderByUploadedAtDesc(userA)).isEmpty();
    }

    @Test
    void preservesDatabaseRecordsForSafeRetryWhenSupabaseAdminDeletionFails() throws Exception {
        doThrow(new AccountDeletionException(HttpStatus.BAD_GATEWAY, "Unable to complete authentication account removal. Please try again."))
                .when(supabaseAuthAdminService).deleteUser(userA);

        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()).claim("amr", freshAmr("password")))))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value("Unable to complete authentication account removal. Please try again."));

        // DB records remain intact so user retains valid context for retry
        assertThat(profileRepository.findById(userA)).isPresent();
        assertThat(documentRepository.findAllByUserIdOrderByUploadedAtDesc(userA)).hasSize(1);

        // Subsequent retry after Admin API recovers completes deletion cleanly
        doNothing().when(supabaseAuthAdminService).deleteUser(userA);

        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()).claim("amr", freshAmr("password")))))
                .andExpect(status().isNoContent());

        verify(supabaseAuthAdminService, times(2)).deleteUser(eq(userA));
        assertThat(profileRepository.findById(userA)).isEmpty();

        // Repeat call after full deletion behaves idempotently without error or touching User B
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()).claim("amr", freshAmr("password")))))
                .andExpect(status().isNoContent());

        assertThat(profileRepository.findById(userB)).isPresent();
    }

    @Test
    void acceptsFreshGoogleOAuthReauthenticationForAccountDeletion() throws Exception {
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("amr", freshAmr("oauth")))))
                .andExpect(status().isNoContent());

        verify(supabaseAuthAdminService).deleteUser(userA);
        assertThat(profileRepository.findById(userA)).isEmpty();
        assertThat(profileRepository.findById(userB)).isPresent();
    }

    @Test
    void rejectsStaleMissingAndMalformedAmrOnDeleteWhileLeavingOrdinaryEndpointsUnaffected() throws Exception {
        long oldSeconds = Instant.now().minusSeconds(600).getEpochSecond();
        long recentRefreshSeconds = Instant.now().minusSeconds(5).getEpochSecond();

        // Ordinary read endpoints continue working cleanly with stale or missing amr
        mockMvc.perform(get("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/documents")
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("amr", List.of(Map.of("method", "password", "timestamp", oldSeconds))))))
                .andExpect(status().isOk());

        // 1. Missing amr rejected
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j.subject(userA.toString()))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));

        // 2. Stale password amr (> 5 minutes old) rejected
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("amr", List.of(Map.of("method", "password", "timestamp", oldSeconds))))))
                .andExpect(status().isForbidden());

        // 3. Background token_refresh with old interactive login rejected
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("amr", List.of(
                                        Map.of("method", "oauth", "timestamp", oldSeconds),
                                        Map.of("method", "token_refresh", "timestamp", recentRefreshSeconds))))))
                .andExpect(status().isForbidden());

        // 4. Malformed timestamp rejected safely without leaking JWT contents
        mockMvc.perform(delete("/api/profile")
                        .with(jwt().jwt(j -> j
                                .subject(userA.toString())
                                .claim("amr", List.of(Map.of("method", "password", "timestamp", "not-a-number"))))))
                .andExpect(status().isForbidden());

        verify(storageService, never()).deleteObject(any(), any());
        verify(supabaseAuthAdminService, never()).deleteUser(any());
        assertThat(profileRepository.findById(userA)).isPresent();
        assertThat(profileRepository.findById(userB)).isPresent();
    }

    private List<Map<String, Object>> freshAmr(String method) {
        return List.of(Map.of("method", method, "timestamp", Instant.now().minusSeconds(10).getEpochSecond()));
    }
}
