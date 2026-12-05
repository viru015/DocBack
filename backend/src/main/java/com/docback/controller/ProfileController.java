package com.docback.controller;

import com.docback.dto.ProfileResponse;
import com.docback.dto.ProfileUpdateRequest;
import com.docback.security.CurrentUserService;
import com.docback.security.RecentAuthenticationValidator;
import com.docback.service.AccountDeletionService;
import com.docback.service.ProfileService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/profile")
public class ProfileController {

    private final ProfileService profileService;
    private final AccountDeletionService accountDeletionService;
    private final CurrentUserService currentUserService;
    private final RecentAuthenticationValidator recentAuthenticationValidator;

    public ProfileController(
            ProfileService profileService,
            AccountDeletionService accountDeletionService,
            CurrentUserService currentUserService,
            RecentAuthenticationValidator recentAuthenticationValidator) {
        this.profileService = profileService;
        this.accountDeletionService = accountDeletionService;
        this.currentUserService = currentUserService;
        this.recentAuthenticationValidator = recentAuthenticationValidator;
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

    @DeleteMapping
    public ResponseEntity<Void> deleteProfile() {
        recentAuthenticationValidator.assertRecentlyAuthenticated(currentUserService.getCurrentJwt());
        accountDeletionService.deleteAccount(currentUserService.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }
}
