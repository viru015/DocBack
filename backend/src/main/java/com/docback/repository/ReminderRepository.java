package com.docback.repository;

import com.docback.entity.Reminder;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ReminderRepository extends JpaRepository<Reminder, UUID> {

    List<Reminder> findAllByUserIdOrderByDueAtAsc(UUID userId);

    Optional<Reminder> findByIdAndUserId(UUID id, UUID userId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM Reminder r WHERE r.userId = :userId")
    int deleteAllByUserId(@Param("userId") UUID userId);
}
