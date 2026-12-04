package com.docback.dto;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record BackupRestoreResponse(
        UUID backupId,
        String backupName,
        String manifestVersion,
        String conflictMode,
        int categoriesRestored,
        int categoriesSkipped,
        int foldersRestored,
        int foldersSkipped,
        int tagsRestored,
        int tagsSkipped,
        int documentsRestored,
        int documentsSkipped,
        long bytesRestored,
        List<String> skippedDocumentTitles,
        OffsetDateTime restoredAt) {
}
