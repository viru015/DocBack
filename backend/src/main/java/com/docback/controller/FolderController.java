package com.docback.controller;

import com.docback.dto.FolderCreateRequest;
import com.docback.dto.FolderResponse;
import com.docback.dto.FolderUpdateRequest;
import com.docback.security.CurrentUserService;
import com.docback.service.FolderService;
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
@RequestMapping("/api/folders")
public class FolderController {

    private final FolderService folderService;
    private final CurrentUserService currentUserService;

    public FolderController(FolderService folderService, CurrentUserService currentUserService) {
        this.folderService = folderService;
        this.currentUserService = currentUserService;
    }

    @GetMapping
    public List<FolderResponse> listFolders() {
        return folderService.listFolders(currentUserService.getCurrentUserId());
    }

    @PostMapping
    public ResponseEntity<FolderResponse> createFolder(@Valid @RequestBody FolderCreateRequest request) {
        FolderResponse created = folderService.createFolder(currentUserService.getCurrentUserId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PatchMapping("/{id}")
    public FolderResponse updateFolder(
            @PathVariable UUID id,
            @Valid @RequestBody FolderUpdateRequest request) {
        return folderService.updateFolder(currentUserService.getCurrentUserId(), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFolder(@PathVariable UUID id) {
        folderService.deleteFolder(currentUserService.getCurrentUserId(), id);
        return ResponseEntity.noContent().build();
    }
}
