package com.docback.service;

import com.docback.dto.TagCreateRequest;
import com.docback.dto.TagResponse;
import com.docback.dto.TagUpdateRequest;
import com.docback.entity.Tag;
import com.docback.exception.BadRequestException;
import com.docback.exception.ConflictException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.DocumentTagRepository;
import com.docback.repository.TagRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TagService {

    private final TagRepository tagRepository;
    private final DocumentTagRepository documentTagRepository;
    private final ActivityLogService activityLogService;

    public TagService(
            TagRepository tagRepository,
            DocumentTagRepository documentTagRepository,
            ActivityLogService activityLogService) {
        this.tagRepository = tagRepository;
        this.documentTagRepository = documentTagRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public List<TagResponse> listTags(UUID userId) {
        Map<UUID, Long> countsByTag = new HashMap<>();
        for (Object[] row : documentTagRepository.countDocumentsByTagForUser(userId)) {
            if (row[0] instanceof UUID tId && row[1] instanceof Number count) {
                countsByTag.put(tId, count.longValue());
            }
        }
        return tagRepository.findAllByUserIdOrderByNameAsc(userId)
                .stream()
                .map(t -> toDto(t, countsByTag.getOrDefault(t.getId(), 0L)))
                .toList();
    }

    @Transactional
    public TagResponse createTag(UUID userId, TagCreateRequest request) {
        String trimmedName = request.name().trim();
        if (trimmedName.isEmpty()) {
            throw new BadRequestException("Tag name is required.");
        }
        if (tagRepository.existsDuplicateName(userId, trimmedName, null)) {
            throw new ConflictException("A tag with that name already exists.");
        }

        Tag tag = new Tag();
        tag.setUserId(userId);
        tag.setName(trimmedName);
        tag.setColor(request.color() != null ? request.color() : "slate");

        Tag saved = tagRepository.save(tag);
        activityLogService.record(
                userId,
                "tag",
                saved.getId(),
                "tag.created",
                Map.of("name", saved.getName()));
        return toDto(saved, userId);
    }

    @Transactional
    public TagResponse updateTag(UUID userId, UUID tagId, TagUpdateRequest request) {
        Tag tag = tagRepository.findByIdAndUserId(tagId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tag not found."));

        if (request.name() != null) {
            String nextName = request.name().trim();
            if (nextName.isEmpty()) {
                throw new BadRequestException("Tag name cannot be blank.");
            }
            if (tagRepository.existsDuplicateName(userId, nextName, tagId)) {
                throw new ConflictException("A tag with that name already exists.");
            }
            tag.setName(nextName);
        }

        if (request.color() != null) {
            tag.setColor(request.color());
        }

        Tag saved = tagRepository.save(tag);
        activityLogService.record(
                userId,
                "tag",
                saved.getId(),
                "tag.updated",
                Map.of("name", saved.getName()));
        return toDto(saved, userId);
    }

    @Transactional
    public void deleteTag(UUID userId, UUID tagId) {
        Tag tag = tagRepository.findByIdAndUserId(tagId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Tag not found."));
        String name = tag.getName();

        documentTagRepository.deleteAllByUserIdAndIdTagId(userId, tagId);
        tagRepository.delete(tag);

        activityLogService.record(
                userId,
                "tag",
                tagId,
                "tag.deleted",
                Map.of("name", name));
    }

    private TagResponse toDto(Tag tag, UUID userId) {
        return toDto(tag, documentTagRepository.countByUserIdAndIdTagId(userId, tag.getId()));
    }

    private TagResponse toDto(Tag tag, long count) {
        return new TagResponse(
                tag.getId(),
                tag.getName(),
                tag.getColor(),
                count,
                tag.getCreatedAt(),
                tag.getUpdatedAt());
    }
}
