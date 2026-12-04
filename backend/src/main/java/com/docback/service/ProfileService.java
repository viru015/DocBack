package com.docback.service;

import com.docback.dto.ProfileResponse;
import com.docback.dto.ProfileUpdateRequest;
import com.docback.entity.Profile;
import com.docback.repository.DocumentRepository;
import com.docback.repository.ProfileRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final DocumentRepository documentRepository;
    private final ActivityLogService activityLogService;

    public ProfileService(
            ProfileRepository profileRepository,
            DocumentRepository documentRepository,
            ActivityLogService activityLogService) {
        this.profileRepository = profileRepository;
        this.documentRepository = documentRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional
    public ProfileResponse getProfile(UUID userId, String jwtEmail) {
        Profile profile = profileRepository.findById(userId)
                .orElseGet(() -> bootstrapFallbackProfile(userId, jwtEmail));
        return toDto(profile, userId);
    }

    @Transactional
    public ProfileResponse updateProfile(UUID userId, String jwtEmail, ProfileUpdateRequest request) {
        Profile profile = profileRepository.findById(userId)
                .orElseGet(() -> bootstrapFallbackProfile(userId, jwtEmail));

        profile.setFullName(request.fullName().trim());
        profile.setEducationLevel(request.educationLevel().trim());
        profile.setInstitution(trimOrNull(request.institution()));
        profile.setAcademicYear(trimOrNull(request.academicYear()));
        profile.setStudentIdLabel(trimOrNull(request.studentIdLabel()));

        if (request.notificationPreferences() != null) {
            Map<String, Object> merged = new HashMap<>(profile.getNotificationPreferences());
            for (String key : new String[]{"expiryAlerts", "reminderEmails", "backupSummaries", "securityNotices"}) {
                if (request.notificationPreferences().get(key) instanceof Boolean b) {
                    merged.put(key, b);
                }
            }
            profile.setNotificationPreferences(merged);
        }

        Profile saved = profileRepository.save(profile);
        activityLogService.record(userId, "profile", saved.getId(), "profile.updated", Map.of());
        return toDto(saved, userId);
    }

    private Profile bootstrapFallbackProfile(UUID userId, String jwtEmail) {
        Profile p = new Profile();
        p.setId(userId);
        String fallbackName = (jwtEmail != null && jwtEmail.contains("@"))
                ? jwtEmail.substring(0, jwtEmail.indexOf('@'))
                : "Student";
        p.setFullName(fallbackName);
        p.setEmail(jwtEmail);
        return profileRepository.save(p);
    }

    private ProfileResponse toDto(Profile profile, UUID userId) {
        long usedBytes = documentRepository.sumFileSizeBytesByUserId(userId);
        return new ProfileResponse(
                profile.getId(),
                profile.getFullName(),
                profile.getEmail(),
                profile.getEducationLevel(),
                profile.getInstitution(),
                profile.getAcademicYear(),
                profile.getStudentIdLabel(),
                profile.getStorageQuotaBytes(),
                usedBytes,
                profile.getNotificationPreferences(),
                profile.getUpdatedAt());
    }

    private String trimOrNull(String val) {
        if (val == null || val.isBlank()) return null;
        return val.trim();
    }
}
