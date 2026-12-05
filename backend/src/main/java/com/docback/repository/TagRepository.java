package com.docback.repository;

import com.docback.entity.Tag;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TagRepository extends JpaRepository<Tag, UUID> {

    List<Tag> findAllByUserIdOrderByNameAsc(UUID userId);

    Optional<Tag> findByIdAndUserId(UUID id, UUID userId);

    boolean existsByIdAndUserId(UUID id, UUID userId);

    @Query("""
            SELECT COUNT(t) > 0 FROM Tag t
            WHERE t.userId = :userId
              AND LOWER(TRIM(t.name)) = LOWER(TRIM(:name))
              AND (:excludeId IS NULL OR t.id <> :excludeId)
            """)
    boolean existsDuplicateName(
            @Param("userId") UUID userId,
            @Param("name") String name,
            @Param("excludeId") UUID excludeId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Tag t WHERE t.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
