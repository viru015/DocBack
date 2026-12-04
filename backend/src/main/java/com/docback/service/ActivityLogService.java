package com.docback.service;

import com.docback.dto.ActivityLogResponse;
import com.docback.dto.PagedResponse;
import com.docback.entity.ActivityLog;
import com.docback.repository.ActivityLogRepository;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActivityLogService {

    private final ActivityLogRepository repository;

    public ActivityLogService(ActivityLogRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public void record(UUID userId, String entityType, UUID entityId, String action, Map<String, Object> metadata) {
        ActivityLog log = new ActivityLog();
        log.setUserId(userId);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setAction(action);
        log.setMetadata(metadata != null ? metadata : Map.of());
        repository.save(log);
    }

    @Transactional(readOnly = true)
    public PagedResponse<ActivityLogResponse> list(UUID userId, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        Page<ActivityLog> results = repository.findAllByUserIdOrderByCreatedAtDesc(
                userId, PageRequest.of(safePage, safeSize));

        return new PagedResponse<>(
                results.getContent().stream().map(this::toDto).toList(),
                results.getNumber(),
                results.getSize(),
                results.getTotalElements(),
                results.getTotalPages());
    }

    private ActivityLogResponse toDto(ActivityLog log) {
        return new ActivityLogResponse(
                log.getId(),
                log.getEntityType(),
                log.getEntityId(),
                log.getAction(),
                log.getMetadata(),
                log.getCreatedAt());
    }
}
