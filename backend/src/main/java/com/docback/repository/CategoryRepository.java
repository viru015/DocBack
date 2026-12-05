package com.docback.repository;

import com.docback.entity.Category;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface CategoryRepository extends JpaRepository<Category, UUID> {

    List<Category> findAllByUserIdOrderBySystemDescNameAsc(UUID userId);

    Optional<Category> findByIdAndUserId(UUID id, UUID userId);

    Optional<Category> findByUserIdAndSlug(UUID userId, String slug);

    boolean existsByUserIdAndSlug(UUID userId, String slug);

    boolean existsByUserIdAndNameIgnoreCase(UUID userId, String name);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Category c WHERE c.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
