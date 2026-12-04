package com.docback.repository;

import com.docback.entity.DocumentTag;
import com.docback.entity.DocumentTagId;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DocumentTagRepository extends JpaRepository<DocumentTag, DocumentTagId> {

    List<DocumentTag> findAllByUserId(UUID userId);

    List<DocumentTag> findAllByUserIdAndIdDocumentId(UUID userId, UUID documentId);

    long countByUserIdAndIdTagId(UUID userId, UUID tagId);

    boolean existsByUserIdAndIdDocumentIdAndIdTagId(UUID userId, UUID documentId, UUID tagId);

    void deleteByUserIdAndIdDocumentIdAndIdTagId(UUID userId, UUID documentId, UUID tagId);

    void deleteAllByUserIdAndIdDocumentId(UUID userId, UUID documentId);

    void deleteAllByUserIdAndIdTagId(UUID userId, UUID tagId);
}
