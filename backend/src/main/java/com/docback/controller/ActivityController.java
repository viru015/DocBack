package com.docback.controller;

import com.docback.dto.ActivityLogResponse;
import com.docback.dto.PagedResponse;
import com.docback.security.CurrentUserService;
import com.docback.service.ActivityLogService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/activity")
public class ActivityController {

    private final ActivityLogService activityLogService;
    private final CurrentUserService currentUserService;

    public ActivityController(ActivityLogService activityLogService, CurrentUserService currentUserService) {
        this.activityLogService = activityLogService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public PagedResponse<ActivityLogResponse> listActivity(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return activityLogService.list(currentUserService.getCurrentUserId(), page, size);
    }
}
