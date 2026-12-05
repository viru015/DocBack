package com.docback.repository;

import com.docback.entity.DocumentTag;
import com.docback.entity.DocumentTagId;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DocumentTagRepository extends JpaRepository<DocumentTag, DocumentTagId> {

    List<DocumentTag> findAllByUserId(UUID userId);

    List<DocumentTag> findAllByUserIdAndIdDocumentIdIn(UUID userId, Collection<UUID> documentIds);

    List<DocumentTag> findAllByUserIdAndIdDocumentId(UUID userId, UUID documentId);

    @Query("SELECT dt.id.tagId, COUNT(dt) FROM DocumentTag dt WHERE dt.userId = :userId GROUP BY dt.id.tagId")
    List<Object[]> countDocumentsByTagForUser(@Param("userId") UUID userId);

    long countByUserIdAndIdTagId(UUID userId, UUID tagId);

    boolean existsByUserIdAndIdDocumentIdAndIdTagId(UUID userId, UUID documentId, UUID tagId);

    void deleteByUserIdAndIdDocumentIdAndIdTagId(UUID userId, UUID documentId, UUID tagId);

    void deleteAllByUserIdAndIdDocumentId(UUID userId, UUID documentId);

    void deleteAllByUserIdAndIdTagId(UUID userId, UUID tagId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM DocumentTag dt WHERE dt.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
