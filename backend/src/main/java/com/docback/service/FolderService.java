package com.docback.service;

import com.docback.dto.FolderCreateRequest;
import com.docback.dto.FolderResponse;
import com.docback.dto.FolderUpdateRequest;
import com.docback.entity.Folder;
import com.docback.exception.BadRequestException;
import com.docback.exception.ConflictException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.DocumentRepository;
import com.docback.repository.FolderRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FolderService {

    private final FolderRepository folderRepository;
    private final DocumentRepository documentRepository;
    private final ActivityLogService activityLogService;

    public FolderService(
            FolderRepository folderRepository,
            DocumentRepository documentRepository,
            ActivityLogService activityLogService) {
        this.folderRepository = folderRepository;
        this.documentRepository = documentRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public List<FolderResponse> listFolders(UUID userId) {
        Map<UUID, Long> countsByFolder = new HashMap<>();
        for (Object[] row : documentRepository.countDocumentsByFolderForUser(userId)) {
            if (row[0] instanceof UUID fId && row[1] instanceof Number count) {
                countsByFolder.put(fId, count.longValue());
            }
        }
        return folderRepository.findAllByUserIdOrderByUpdatedAtDesc(userId)
                .stream()
                .map(f -> toDto(f, countsByFolder.getOrDefault(f.getId(), 0L)))
                .toList();
    }

    @Transactional
    public FolderResponse createFolder(UUID userId, FolderCreateRequest request) {
        String name = request.name().trim();
        UUID parentId = request.parentFolderId();
        if (parentId != null && !folderRepository.existsByIdAndUserId(parentId, userId)) {
            throw new ResourceNotFoundException("Parent folder not found.");
        }
        if (folderRepository.existsDuplicateName(userId, parentId, name, null)) {
            throw new ConflictException("A folder with this name already exists in the selected location.");
        }

        Folder folder = new Folder();
        folder.setUserId(userId);
        folder.setParentFolderId(parentId);
        folder.setName(name);
        folder.setDescription(trimOrNull(request.description()));
        folder.setColor(request.color() != null ? request.color() : "blue");

        Folder saved = folderRepository.save(folder);
        activityLogService.record(
                userId,
                "folder",
                saved.getId(),
                "folder.created",
                Map.of("name", saved.getName()));
        return toDto(saved, userId);
    }

    @Transactional
    public FolderResponse updateFolder(UUID userId, UUID folderId, FolderUpdateRequest request) {
        Folder folder = folderRepository.findByIdAndUserId(folderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Folder not found."));

        UUID nextParent = folder.getParentFolderId();
        if (Boolean.TRUE.equals(request.clearParentFolder())) {
            nextParent = null;
        } else if (request.parentFolderId() != null) {
            if (Objects.equals(request.parentFolderId(), folderId)) {
                throw new BadRequestException("A folder cannot be its own parent.");
            }
            if (!folderRepository.existsByIdAndUserId(request.parentFolderId(), userId)) {
                throw new ResourceNotFoundException("Parent folder not found.");
            }
            nextParent = request.parentFolderId();
        }

        String nextName = request.name() != null ? request.name().trim() : folder.getName();
        if (nextName.isEmpty()) {
            throw new BadRequestException("Folder name cannot be blank.");
        }
        if (folderRepository.existsDuplicateName(userId, nextParent, nextName, folderId)) {
            throw new ConflictException("A folder with this name already exists in the selected location.");
        }

        folder.setName(nextName);
        folder.setParentFolderId(nextParent);
        if (request.description() != null) {
            folder.setDescription(trimOrNull(request.description()));
        }
        if (request.color() != null) {
            folder.setColor(request.color());
        }

        Folder saved = folderRepository.save(folder);
        activityLogService.record(
                userId,
                "folder",
                saved.getId(),
                "folder.updated",
                Map.of("name", saved.getName()));
        return toDto(saved, userId);
    }

    @Transactional
    public void deleteFolder(UUID userId, UUID folderId) {
        Folder folder = folderRepository.findByIdAndUserId(folderId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Folder not found."));
        String name = folder.getName();
        folderRepository.delete(folder);
        activityLogService.record(
                userId,
                "folder",
                folderId,
                "folder.deleted",
                Map.of("name", name));
    }

    private FolderResponse toDto(Folder folder, UUID userId) {
        return toDto(folder, documentRepository.countByUserIdAndFolderId(userId, folder.getId()));
    }

    private FolderResponse toDto(Folder folder, long docCount) {
        return new FolderResponse(
                folder.getId(),
                folder.getParentFolderId(),
                folder.getName(),
                folder.getDescription(),
                folder.getColor(),
                docCount,
                folder.getCreatedAt(),
                folder.getUpdatedAt());
    }

    private String trimOrNull(String val) {
        return (val == null || val.isBlank()) ? null : val.trim();
    }
}
