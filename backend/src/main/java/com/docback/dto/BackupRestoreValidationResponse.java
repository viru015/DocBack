package com.docback.dto;

import java.util.List;
import java.util.UUID;

public record BackupRestoreValidationResponse(
        UUID backupId,
        String manifestVersion,
        int fileCount,
        List<String> fileEntries,
        boolean valid) {
}
