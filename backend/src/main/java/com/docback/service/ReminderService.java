package com.docback.service;

import com.docback.dto.ReminderCreateRequest;
import com.docback.dto.ReminderResponse;
import com.docback.dto.ReminderUpdateRequest;
import com.docback.entity.Document;
import com.docback.entity.Reminder;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.DocumentRepository;
import com.docback.repository.ReminderRepository;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ReminderService {

    private final ReminderRepository reminderRepository;
    private final DocumentRepository documentRepository;
    private final ActivityLogService activityLogService;

    public ReminderService(
            ReminderRepository reminderRepository,
            DocumentRepository documentRepository,
            ActivityLogService activityLogService) {
        this.reminderRepository = reminderRepository;
        this.documentRepository = documentRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public List<ReminderResponse> listReminders(UUID userId) {
        Map<UUID, String> docTitleMap = documentRepository.findAllByUserIdOrderByUploadedAtDesc(userId)
                .stream()
                .collect(Collectors.toMap(Document::getId, Document::getTitle, (a, b) -> a));

        return reminderRepository.findAllByUserIdOrderByDueAtAsc(userId)
                .stream()
                .map(rem -> toDto(rem, rem.getDocumentId() != null ? docTitleMap.get(rem.getDocumentId()) : null))
                .toList();
    }

    @Transactional
    public ReminderResponse createReminder(UUID userId, ReminderCreateRequest request) {
        String linkedTitle = null;
        if (request.documentId() != null) {
            Document linked = documentRepository.findByIdAndUserId(request.documentId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Linked document not found."));
            linkedTitle = linked.getTitle();
        }

        Reminder reminder = new Reminder();
        reminder.setUserId(userId);
        reminder.setDocumentId(request.documentId());
        reminder.setTitle(request.title().trim());
        reminder.setReminderType(request.reminderType());
        reminder.setDueAt(request.dueAt().withOffsetSameInstant(ZoneOffset.UTC));
        reminder.setCompleted(false);
        reminder.setCompletedAt(null);
        reminder.setNotes(trimOrNull(request.notes()));

        Reminder saved = reminderRepository.save(reminder);
        activityLogService.record(
                userId,
                "reminder",
                saved.getId(),
                "reminder.created",
                Map.of("title", saved.getTitle()));
        return toDto(saved, linkedTitle);
    }

    @Transactional
    public ReminderResponse updateReminder(UUID userId, UUID reminderId, ReminderUpdateRequest request) {
        Reminder reminder = reminderRepository.findByIdAndUserId(reminderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Reminder not found."));

        if (Boolean.TRUE.equals(request.clearDocument())) {
            reminder.setDocumentId(null);
        } else if (request.documentId() != null) {
            documentRepository.findByIdAndUserId(request.documentId(), userId)
                    .orElseThrow(() -> new ResourceNotFoundException("Linked document not found."));
            reminder.setDocumentId(request.documentId());
        }

        if (request.title() != null && !request.title().isBlank()) {
            reminder.setTitle(request.title().trim());
        }
        if (request.reminderType() != null) {
            reminder.setReminderType(request.reminderType());
        }
        if (request.dueAt() != null) {
            reminder.setDueAt(request.dueAt().withOffsetSameInstant(ZoneOffset.UTC));
        }
        if (request.notes() != null) {
            reminder.setNotes(trimOrNull(request.notes()));
        }
        if (request.completed() != null) {
            boolean nextCompleted = request.completed();
            reminder.setCompleted(nextCompleted);
            reminder.setCompletedAt(nextCompleted ? OffsetDateTime.now(ZoneOffset.UTC) : null);
        }

        Reminder saved = reminderRepository.save(reminder);
        String linkedTitle = saved.getDocumentId() != null
                ? documentRepository.findByIdAndUserId(saved.getDocumentId(), userId)
                        .map(Document::getTitle)
                        .orElse(null)
                : null;

        activityLogService.record(
                userId,
                "reminder",
                saved.getId(),
                "reminder.updated",
                Map.of("title", saved.getTitle(), "completed", saved.isCompleted()));
        return toDto(saved, linkedTitle);
    }

    @Transactional
    public void deleteReminder(UUID userId, UUID reminderId) {
        Reminder reminder = reminderRepository.findByIdAndUserId(reminderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Reminder not found."));
        String title = reminder.getTitle();
        reminderRepository.delete(reminder);
        activityLogService.record(
                userId,
                "reminder",
                reminderId,
                "reminder.deleted",
                Map.of("title", title));
    }

    private ReminderResponse toDto(Reminder r, String docTitle) {
        return new ReminderResponse(
                r.getId(),
                r.getDocumentId(),
                docTitle,
                r.getTitle(),
                r.getReminderType(),
                r.getDueAt(),
                r.isCompleted(),
                r.getCompletedAt(),
                r.getNotes(),
                r.getCreatedAt(),
                r.getUpdatedAt());
    }

    private String trimOrNull(String val) {
        return (val == null || val.isBlank()) ? null : val.trim();
    }
}
