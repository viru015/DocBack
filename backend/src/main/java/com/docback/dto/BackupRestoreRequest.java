package com.docback.dto;

public record BackupRestoreRequest(
        RestoreConflictMode onConflict) {
}
