package com.docback.service;

import com.docback.dto.CategoryCreateRequest;
import com.docback.dto.CategoryResponse;
import com.docback.entity.Category;
import com.docback.exception.BadRequestException;
import com.docback.exception.ConflictException;
import com.docback.exception.ResourceNotFoundException;
import com.docback.repository.CategoryRepository;
import com.docback.repository.DocumentRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CategoryService {

    private final CategoryRepository categoryRepository;
    private final DocumentRepository documentRepository;
    private final ActivityLogService activityLogService;

    public CategoryService(
            CategoryRepository categoryRepository,
            DocumentRepository documentRepository,
            ActivityLogService activityLogService) {
        this.categoryRepository = categoryRepository;
        this.documentRepository = documentRepository;
        this.activityLogService = activityLogService;
    }

    @Transactional(readOnly = true)
    public List<CategoryResponse> listCategories(UUID userId) {
        Map<UUID, Long> countsByCategory = new HashMap<>();
        for (Object[] row : documentRepository.countDocumentsByCategoryForUser(userId)) {
            if (row[0] instanceof UUID cId && row[1] instanceof Number count) {
                countsByCategory.put(cId, count.longValue());
            }
        }
        return categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userId)
                .stream()
                .map(c -> toDto(c, countsByCategory.getOrDefault(c.getId(), 0L)))
                .toList();
    }

    @Transactional
    public CategoryResponse createCategory(UUID userId, CategoryCreateRequest request) {
        String trimmedName = request.name().trim();
        if (categoryRepository.existsByUserIdAndNameIgnoreCase(userId, trimmedName)) {
            throw new ConflictException("A category with that name already exists.");
        }

        String slug = toSlug(trimmedName);
        if (categoryRepository.existsByUserIdAndSlug(userId, slug)) {
            throw new ConflictException("A category with a matching slug already exists.");
        }

        Category category = new Category();
        category.setUserId(userId);
        category.setName(trimmedName);
        category.setSlug(slug);
        category.setDescription(request.description() != null && !request.description().isBlank()
                ? request.description().trim()
                : null);
        category.setSystem(false);

        Category saved = categoryRepository.save(category);
        activityLogService.record(
                userId,
                "category",
                saved.getId(),
                "category.created",
                Map.of("name", saved.getName()));
        return toDto(saved, userId);
    }

    /**
     * Deletes a user-created custom category.
     * System categories cannot be deleted. Any documents currently assigned to the deleted
     * category are safely reassigned to the user's "Others" (or remaining system) category inside
     * the same transaction so user documents are never deleted or rejected by FK constraints.
     */
    @Transactional
    public void deleteCategory(UUID userId, UUID categoryId) {
        Category category = categoryRepository.findByIdAndUserId(categoryId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found."));
        if (category.isSystem()) {
            throw new BadRequestException("System categories cannot be deleted.");
        }

        Category fallback = categoryRepository.findByUserIdAndSlug(userId, "others")
                .filter(c -> !c.getId().equals(categoryId))
                .orElseGet(() -> categoryRepository.findAllByUserIdOrderBySystemDescNameAsc(userId)
                        .stream()
                        .filter(c -> c.isSystem() && !c.getId().equals(categoryId))
                        .findFirst()
                        .orElseThrow(() -> new BadRequestException(
                                "Cannot delete category because no fallback system category exists.")));

        int reassignedCount = documentRepository.reassignCategory(userId, categoryId, fallback.getId());
        String deletedName = category.getName();
        categoryRepository.delete(category);

        activityLogService.record(
                userId,
                "category",
                categoryId,
                "category.deleted",
                Map.of(
                        "name", deletedName,
                        "fallbackCategory", fallback.getName(),
                        "reassignedDocuments", reassignedCount));
    }

    private CategoryResponse toDto(Category category, UUID userId) {
        return toDto(category, documentRepository.countByUserIdAndCategoryId(userId, category.getId()));
    }

    private CategoryResponse toDto(Category category, long docCount) {
        return new CategoryResponse(
                category.getId(),
                category.getName(),
                category.getSlug(),
                category.getDescription(),
                category.isSystem(),
                docCount,
                category.getCreatedAt());
    }

    private String toSlug(String input) {
        String slug = input.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        if (slug.isEmpty()) {
            throw new BadRequestException("Category name must contain alphanumeric characters.");
        }
        return slug;
    }
}
