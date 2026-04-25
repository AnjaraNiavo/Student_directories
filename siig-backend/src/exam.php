<?php

declare(strict_types=1);

/**
 * Exam Management System
 * Handles online exams with MCQ, monitoring, and screen capture
 */

/**
 * List all exams (with role-based filtering)
 */
function exams_list(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $role = (string)($u['role'] ?? '');
    
    if ($role === 'etudiant') {
        $stmt = db()->query('
            SELECT 
                e.id, e.semester_id, e.class_id, e.subject_id, e.teacher_id,
                e.title, e.description, e.exam_date, e.start_time, e.end_time,
                e.duration_minutes, e.total_points, e.passing_score, e.is_published,
                e.created_at, s.title as subject_title, c.title as class_title
            FROM exams e
            LEFT JOIN subjects s ON e.subject_id = s.id
            LEFT JOIN classes c ON e.class_id = c.id
            WHERE e.is_published = 1 AND e.exam_date IS NOT NULL
            ORDER BY e.exam_date DESC
        ');
        return respond(200, ['items' => $stmt->fetchAll()]);
    }

    $forbidden = require_role($u, ['admin', 'prof']);
    if ($forbidden) {
        return $forbidden;
    }

    if ($role === 'prof') {
        $teacherId = isset($u['teacher_id']) ? (int)$u['teacher_id'] : 0;
        if ($teacherId <= 0) {
            return respond(200, ['items' => []]);
        }
        $stmt = db()->prepare('
            SELECT 
                e.id, e.semester_id, e.class_id, e.subject_id, e.teacher_id,
                e.title, e.description, e.exam_date, e.start_time, e.end_time,
                e.duration_minutes, e.total_points, e.passing_score, e.is_published,
                e.created_at, COUNT(eq.id) as question_count
            FROM exams e
            LEFT JOIN exam_questions eq ON e.id = eq.exam_id
            WHERE e.teacher_id = :tid
            GROUP BY e.id
            ORDER BY e.exam_date DESC
        ');
        $stmt->execute([':tid' => $teacherId]);
        return respond(200, ['items' => $stmt->fetchAll()]);
    }

    $stmt = db()->query('
        SELECT 
            e.id, e.semester_id, e.class_id, e.subject_id, e.teacher_id,
            e.title, e.description, e.exam_date, e.start_time, e.end_time,
            e.duration_minutes, e.total_points, e.passing_score, e.is_published,
            e.created_at, COUNT(eq.id) as question_count
        FROM exams e
        LEFT JOIN exam_questions eq ON e.id = eq.exam_id
        GROUP BY e.id
        ORDER BY e.exam_date DESC
    ');
    return respond(200, ['items' => $stmt->fetchAll()]);
}

/**
 * Create a new exam
 */
function exams_create(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $forbidden = require_role($u, ['admin', 'prof']);
    if ($forbidden) {
        return $forbidden;
    }

    $body = json_input();
    $missing = require_fields($body, [
        'semester_id', 'class_id', 'subject_id', 'teacher_id',
        'title', 'duration_minutes', 'total_points'
    ]);

    if ($missing) {
        return $missing;
    }

    try {
        $stmt = db()->prepare('
            INSERT INTO exams (
                semester_id, class_id, subject_id, teacher_id, 
                title, description, exam_date, start_time, end_time,
                duration_minutes, total_points, passing_score, 
                require_screen_capture, enable_proctoring, is_published, created_at
            ) VALUES (
                :semester_id, :class_id, :subject_id, :teacher_id,
                :title, :description, :exam_date, :start_time, :end_time,
                :duration_minutes, :total_points, :passing_score,
                :require_screen_capture, :enable_proctoring, :is_published, :created_at
            )
        ');

        $stmt->execute([
            ':semester_id' => (int)$body['semester_id'],
            ':class_id' => (int)$body['class_id'],
            ':subject_id' => (int)$body['subject_id'],
            ':teacher_id' => (int)$body['teacher_id'],
            ':title' => (string)($body['title'] ?? ''),
            ':description' => (string)($body['description'] ?? ''),
            ':exam_date' => (string)($body['exam_date'] ?? null),
            ':start_time' => (string)($body['start_time'] ?? null),
            ':end_time' => (string)($body['end_time'] ?? null),
            ':duration_minutes' => (int)($body['duration_minutes'] ?? 120),
            ':total_points' => (float)($body['total_points'] ?? 100),
            ':passing_score' => (float)($body['passing_score'] ?? 50),
            ':require_screen_capture' => (int)($body['require_screen_capture'] ?? 1),
            ':enable_proctoring' => (int)($body['enable_proctoring'] ?? 1),
            ':is_published' => 0,
            ':created_at' => date('Y-m-d H:i:s')
        ]);

        $examId = (int)db()->lastInsertId();
        return respond(201, ['id' => $examId, 'message' => 'Exam created successfully']);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Add a question to an exam
 */
function exams_add_question(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $forbidden = require_role($u, ['admin', 'prof']);
    if ($forbidden) {
        return $forbidden;
    }

    $body = json_input();
    $missing = require_fields($body, ['exam_id', 'question_text', 'question_type', 'points']);

    if ($missing) {
        return $missing;
    }

    try {
        // Verify teacher owns this exam
        $exam = db()->prepare('SELECT teacher_id FROM exams WHERE id = :id');
        $exam->execute([':id' => (int)$body['exam_id']]);
        $examData = $exam->fetch();

        if (!$examData || $examData['teacher_id'] !== (int)$u['teacher_id']) {
            return respond(403, ['error' => 'You cannot add questions to this exam']);
        }

        $stmt = db()->prepare('
            INSERT INTO exam_questions (
                exam_id, question_text, question_type, points,
                correct_answer_index, shuffle_answers, created_at
            ) VALUES (
                :exam_id, :question_text, :question_type, :points,
                :correct_answer_index, :shuffle_answers, :created_at
            )
        ');

        $stmt->execute([
            ':exam_id' => (int)$body['exam_id'],
            ':question_text' => (string)($body['question_text'] ?? ''),
            ':question_type' => (string)($body['question_type'] ?? 'multiple_choice'), // 'multiple_choice', 'true_false', 'short_answer'
            ':points' => (float)($body['points'] ?? 1),
            ':correct_answer_index' => isset($body['correct_answer_index']) ? (int)$body['correct_answer_index'] : null,
            ':shuffle_answers' => (int)($body['shuffle_answers'] ?? 1),
            ':created_at' => date('Y-m-d H:i:s')
        ]);

        $questionId = (int)db()->lastInsertId();

        // Add answer options if provided
        if (isset($body['options']) && is_array($body['options'])) {
            $answerStmt = db()->prepare('
                INSERT INTO exam_answers (question_id, answer_text, answer_order, created_at)
                VALUES (:question_id, :answer_text, :answer_order, :created_at)
            ');

            foreach ($body['options'] as $index => $option) {
                $answerStmt->execute([
                    ':question_id' => $questionId,
                    ':answer_text' => (string)$option,
                    ':answer_order' => $index,
                    ':created_at' => date('Y-m-d H:i:s')
                ]);
            }
        }

        return respond(201, ['question_id' => $questionId, 'message' => 'Question added successfully']);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Get exam details with all questions
 */
function exams_get_details(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $body = json_input();
    if (!isset($body['exam_id'])) {
        return respond(400, ['error' => 'exam_id is required']);
    }

    try {
        $examId = (int)$body['exam_id'];
        
        $examStmt = db()->prepare('SELECT * FROM exams WHERE id = :id');
        $examStmt->execute([':id' => $examId]);
        $exam = $examStmt->fetch();

        if (!$exam) {
            return respond(404, ['error' => 'Exam not found']);
        }

        // Get all questions
        $questionsStmt = db()->prepare('
            SELECT id, question_text, question_type, points, shuffle_answers
            FROM exam_questions
            WHERE exam_id = :exam_id
            ORDER BY id ASC
        ');
        $questionsStmt->execute([':exam_id' => $examId]);
        $questions = $questionsStmt->fetchAll();

        // Get answers for each question
        foreach ($questions as &$question) {
            $answersStmt = db()->prepare('
                SELECT id, answer_text, answer_order
                FROM exam_answers
                WHERE question_id = :question_id
                ORDER BY answer_order ASC
            ');
            $answersStmt->execute([':question_id' => (int)$question['id']]);
            $question['answers'] = $answersStmt->fetchAll();
        }

        $exam['questions'] = $questions;
        return respond(200, $exam);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Start an exam session for a student
 */
function exams_start_session(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    if ($u['role'] !== 'etudiant') {
        return respond(403, ['error' => 'Only students can start exam sessions']);
    }

    $body = json_input();
    $missing = require_fields($body, ['exam_id', 'student_id']);
    if ($missing) {
        return $missing;
    }

    try {
        $examId = (int)$body['exam_id'];
        $studentId = (int)$body['student_id'];

        // Verify student identity
        $studentStmt = db()->prepare('SELECT id FROM students WHERE id = :id');
        $studentStmt->execute([':id' => $studentId]);
        if (!$studentStmt->fetch()) {
            return respond(404, ['error' => 'Student not found']);
        }

        // Check if already has active session
        $sessionCheck = db()->prepare('
            SELECT id FROM exam_sessions
            WHERE exam_id = :exam_id AND student_id = :student_id 
            AND status = "in_progress"
        ');
        $sessionCheck->execute([':exam_id' => $examId, ':student_id' => $studentId]);
        if ($sessionCheck->fetch()) {
            return respond(400, ['error' => 'Student already has an active session for this exam']);
        }

        // Create session
        $stmt = db()->prepare('
            INSERT INTO exam_sessions (
                exam_id, student_id, ip_address, user_agent,
                status, started_at, created_at
            ) VALUES (
                :exam_id, :student_id, :ip_address, :user_agent,
                "in_progress", :started_at, :created_at
            )
        ');

        $stmt->execute([
            ':exam_id' => $examId,
            ':student_id' => $studentId,
            ':ip_address' => $_SERVER['REMOTE_ADDR'] ?? '',
            ':user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? '',
            ':started_at' => date('Y-m-d H:i:s'),
            ':created_at' => date('Y-m-d H:i:s')
        ]);

        $sessionId = (int)db()->lastInsertId();

        // Get exam details
        $examStmt = db()->prepare('SELECT duration_minutes FROM exams WHERE id = :id');
        $examStmt->execute([':id' => $examId]);
        $exam = $examStmt->fetch();

        return respond(200, [
            'session_id' => $sessionId,
            'exam_id' => $examId,
            'duration_minutes' => $exam['duration_minutes'] ?? 120,
            'message' => 'Exam session started'
        ]);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Submit an exam answer
 */
function exams_submit_answer(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $body = json_input();
    $missing = require_fields($body, ['session_id', 'question_id', 'student_answer']);
    if ($missing) {
        return $missing;
    }

    try {
        $stmt = db()->prepare('
            INSERT INTO exam_submissions (
                session_id, question_id, student_answer,
                submitted_at, created_at
            ) VALUES (
                :session_id, :question_id, :student_answer,
                :submitted_at, :created_at
            )
        ');

        $stmt->execute([
            ':session_id' => (int)$body['session_id'],
            ':question_id' => (int)$body['question_id'],
            ':student_answer' => (string)($body['student_answer'] ?? ''),
            ':submitted_at' => date('Y-m-d H:i:s'),
            ':created_at' => date('Y-m-d H:i:s')
        ]);

        return respond(200, ['message' => 'Answer submitted']);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Complete exam session
 */
function exams_end_session(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $body = json_input();
    if (!isset($body['session_id'])) {
        return respond(400, ['error' => 'session_id is required']);
    }

    try {
        $sessionId = (int)$body['session_id'];

        // Verify session
        $sessionStmt = db()->prepare('SELECT * FROM exam_sessions WHERE id = :id');
        $sessionStmt->execute([':id' => $sessionId]);
        $session = $sessionStmt->fetch();

        if (!$session) {
            return respond(404, ['error' => 'Session not found']);
        }

        // Update session status
        $stmt = db()->prepare('
            UPDATE exam_sessions
            SET status = "completed", ended_at = :ended_at
            WHERE id = :id
        ');
        $stmt->execute([
            ':ended_at' => date('Y-m-d H:i:s'),
            ':id' => $sessionId
        ]);

        // Calculate score
        $score = calculate_exam_score($session['exam_id'], $sessionId);

        return respond(200, [
            'message' => 'Exam session completed',
            'score' => $score,
            'session_id' => $sessionId
        ]);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Capture and store screen screenshot
 */
function exams_capture_screen(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $body = json_input();
    $missing = require_fields($body, ['session_id', 'screenshot_data']);
    if ($missing) {
        return $missing;
    }

    try {
        $sessionId = (int)$body['session_id'];
        $screenshotData = (string)($body['screenshot_data'] ?? '');
        
        // Decode base64 screenshot
        $imageData = base64_decode(preg_replace('#^data:image/[^;]+;base64,#', '', $screenshotData), true);
        
        if ($imageData === false) {
            return respond(400, ['error' => 'Invalid screenshot data']);
        }

        // Save to storage
        $timestamp = date('Y-m-d_H-i-s');
        $filename = "screen_capture_{$sessionId}_{$timestamp}_" . uniqid() . ".png";
        $filepath = __DIR__ . '/../storage/screens/' . $filename;

        // Create directory if not exists
        if (!is_dir(dirname($filepath))) {
            mkdir(dirname($filepath), 0755, true);
        }

        file_put_contents($filepath, $imageData);

        // Record in database
        $stmt = db()->prepare('
            INSERT INTO screen_captures (
                session_id, filename, capture_timestamp, created_at
            ) VALUES (
                :session_id, :filename, :capture_timestamp, :created_at
            )
        ');

        $stmt->execute([
            ':session_id' => $sessionId,
            ':filename' => $filename,
            ':capture_timestamp' => date('Y-m-d H:i:s'),
            ':created_at' => date('Y-m-d H:i:s')
        ]);

        return respond(201, [
            'filename' => $filename,
            'message' => 'Screen captured and stored'
        ]);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Get screen captures for an exam session (for proctoring)
 */
function exams_get_session_captures(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $forbidden = require_role($u, ['admin', 'prof']);
    if ($forbidden) {
        return $forbidden;
    }

    $body = json_input();
    if (!isset($body['session_id'])) {
        return respond(400, ['error' => 'session_id is required']);
    }

    try {
        $stmt = db()->prepare('
            SELECT id, filename, capture_timestamp, created_at
            FROM screen_captures
            WHERE session_id = :session_id
            ORDER BY capture_timestamp ASC
        ');
        $stmt->execute([':session_id' => (int)$body['session_id']]);
        $captures = $stmt->fetchAll();

        return respond(200, ['items' => $captures]);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}

/**
 * Calculate exam score based on submitted answers
 */
function calculate_exam_score(int $examId, int $sessionId): float
{
    try {
        // Get correct answers
        $correctStmt = db()->prepare('
            SELECT eq.id, eq.points, eq.correct_answer_index
            FROM exam_questions eq
            WHERE eq.exam_id = :exam_id
        ');
        $correctStmt->execute([':exam_id' => $examId]);
        $questions = $correctStmt->fetchAll();

        $totalScore = 0;

        foreach ($questions as $question) {
            // Get student answer
            $answerStmt = db()->prepare('
                SELECT student_answer FROM exam_submissions
                WHERE session_id = :session_id AND question_id = :question_id
                LIMIT 1
            ');
            $answerStmt->execute([
                ':session_id' => $sessionId,
                ':question_id' => (int)$question['id']
            ]);
            $submission = $answerStmt->fetch();

            if ($submission && (int)$submission['student_answer'] === (int)$question['correct_answer_index']) {
                $totalScore += (float)$question['points'];
            }
        }

        return $totalScore;
    } catch (Throwable $e) {
        return 0;
    }
}

/**
 * Get exam results for reporting
 */
function exams_get_results(): array
{
    $u = auth_user();
    if ($u === null) {
        return respond(401, ['error' => 'unauthorized']);
    }

    $forbidden = require_role($u, ['admin', 'prof']);
    if ($forbidden) {
        return $forbidden;
    }

    $body = json_input();
    if (!isset($body['exam_id'])) {
        return respond(400, ['error' => 'exam_id is required']);
    }

    try {
        $examId = (int)$body['exam_id'];

        $stmt = db()->prepare('
            SELECT 
                es.id as session_id,
                es.student_id,
                s.first_name,
                s.last_name,
                es.started_at,
                es.ended_at,
                COALESCE(
                    (SELECT SUM(eq.points) FROM exam_questions eq 
                     INNER JOIN exam_submissions esub ON esub.question_id = eq.id
                     WHERE esub.session_id = es.id
                     AND esub.student_answer = eq.correct_answer_index), 0
                ) as score
            FROM exam_sessions es
            LEFT JOIN students s ON es.student_id = s.id
            WHERE es.exam_id = :exam_id
            ORDER BY es.student_id ASC
        ');
        $stmt->execute([':exam_id' => $examId]);
        $results = $stmt->fetchAll();

        return respond(200, ['items' => $results]);
    } catch (Throwable $e) {
        return respond(500, ['error' => $e->getMessage()]);
    }
}
