package com.docback.controller;

import com.docback.dto.ProfileResponse;
import com.docback.dto.ProfileUpdateRequest;
import com.docback.security.CurrentUserService;
import com.docback.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final ProfileService profileService;
    private final CurrentUserService currentUserService;

    public ProfileController(ProfileService profileService, CurrentUserService currentUserService) {
        this.profileService = profileService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public ProfileResponse getProfile() {
        return profileService.getProfile(
                currentUserService.getCurrentUserId(),
                currentUserService.getCurrentUserEmail());
    }

    @PutMapping
    public ProfileResponse updateProfile(@Valid @RequestBody ProfileUpdateRequest request) {
        return profileService.updateProfile(
                currentUserService.getCurrentUserId(),
                currentUserService.getCurrentUserEmail(),
                request);
    }
}
