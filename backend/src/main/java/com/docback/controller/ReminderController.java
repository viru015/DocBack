package com.docback.controller;

import com.docback.dto.ReminderCreateRequest;
import com.docback.dto.ReminderResponse;
import com.docback.dto.ReminderUpdateRequest;
import com.docback.security.CurrentUserService;
import com.docback.service.ReminderService;
import jakarta.validation.Valid;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reminders")
public class ReminderController {

    private final ReminderService reminderService;
    private final CurrentUserService currentUserService;

    public ReminderController(ReminderService reminderService, CurrentUserService currentUserService) {
        this.reminderService = reminderService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public List<ReminderResponse> listReminders() {
        return reminderService.listReminders(currentUserService.getCurrentUserId());
    }

    @PostMapping
    public ResponseEntity<ReminderResponse> createReminder(
            @Valid @RequestBody ReminderCreateRequest request) {
        ReminderResponse created = reminderService.createReminder(
                currentUserService.getCurrentUserId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    public ReminderResponse updateReminder(
            @PathVariable UUID id,
            @Valid @RequestBody ReminderUpdateRequest request) {
        return reminderService.updateReminder(currentUserService.getCurrentUserId(), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteReminder(@PathVariable UUID id) {
        reminderService.deleteReminder(currentUserService.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
