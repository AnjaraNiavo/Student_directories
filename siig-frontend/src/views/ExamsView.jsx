import React, { useEffect, useState, useRef } from 'react'
import { apiGet, apiPost } from '../api.js'

export default function ExamsView({ role, Button, Input, Select, onError, userId }) {
  const [exams, setExams] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedExam, setSelectedExam] = useState(null)
  const [sessionActive, setSessionActive] = useState(false)
  const [sessionId, setSessionId] = useState(null)
  const [timeRemaining, setTimeRemaining] = useState(0)
  const [answers, setAnswers] = useState({})
  const [captureInterval, setCaptureInterval] = useState(null)
  const canvasRef = useRef(null)
  const videoRef = useRef(null)

  const isStudent = role === 'etudiant'
  const isTeacher = role === 'prof' || role === 'admin'

  // Load exams list
  useEffect(() => {
    loadExams()
  }, [role])

  const loadExams = async () => {
    try {
      setLoading(true)
      const resp = await apiGet('/api/exams')
      if (resp.ok) {
        setExams(resp.items || [])
      }
    } catch (err) {
      onError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Get exam details
  const handleSelectExam = async (exam) => {
    try {
      const resp = await apiGet('/api/exams/' + exam.id, { exam_id: exam.id })
      if (resp.questions) {
        setSelectedExam(resp)
        setAnswers({})
      }
    } catch (err) {
      onError(err.message)
    }
  }

  // Start exam session
  const handleStartExam = async () => {
    try {
      const resp = await apiPost('/api/exams/sessions/start', {
        exam_id: selectedExam.id,
        student_id: userId
      })

      if (resp.session_id) {
        setSessionId(resp.session_id)
        setSessionActive(true)
        setTimeRemaining(resp.duration_minutes * 60)

        // Start screen capture if required
        if (selectedExam.require_screen_capture) {
          startScreenCapture(resp.session_id)
        }
      }
    } catch (err) {
      onError(err.message)
    }
  }

  // Start screen capture
  const startScreenCapture = (sessId) => {
    const interval = setInterval(async () => {
      try {
        const canvas = await captureScreen()
        if (canvas) {
          const imageData = canvas.toDataURL('image/png')
          await apiPost('/api/exams/capture-screen', {
            session_id: sessId,
            screenshot_data: imageData
          })
        }
      } catch (err) {
        console.error('Screen capture error:', err)
      }
    }, 30000) // Capture every 30 seconds

    setCaptureInterval(interval)
  }

  // Capture screen
  const captureScreen = async () => {
    try {
      const canvas = await html2canvas(document.body)
      return canvas
    } catch (err) {
      console.error('Capture failed:', err)
      return null
    }
  }

  // Timer countdown
  useEffect(() => {
    if (!sessionActive || timeRemaining <= 0) return

    const timer = setInterval(() => {
      setTimeRemaining(t => {
        if (t <= 1) {
          handleEndExam()
          return 0
        }
        return t - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [sessionActive, timeRemaining])

  // Submit answer
  const handleAnswerChange = (questionId, answerIndex) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: answerIndex
    }))
  }

  // Submit answer to server
  const handleSubmitAnswer = async (questionId) => {
    try {
      await apiPost('/api/exams/sessions/answers', {
        session_id: sessionId,
        question_id: questionId,
        student_answer: answers[questionId]
      })
    } catch (err) {
      onError(err.message)
    }
  }

  // End exam
  const handleEndExam = async () => {
    try {
      if (captureInterval) clearInterval(captureInterval)

      const resp = await apiPost('/api/exams/sessions/end', {
        session_id: sessionId
      })

      setSessionActive(false)
      setSelectedExam(null)
      onError(`Exam completed! Your score: ${resp.score}/${selectedExam.total_points}`)
      loadExams()
    } catch (err) {
      onError(err.message)
    }
  }

  const formatTime = (seconds) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = seconds % 60
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }

  if (loading) return <div>Loading...</div>

  // Student view - take exam
  if (isStudent) {
    if (sessionActive && selectedExam) {
      return (
        <div style={{ padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h2>{selectedExam.title}</h2>
            <div style={{ fontSize: '24px', fontWeight: 'bold', color: timeRemaining < 300 ? 'red' : 'black' }}>
              ⏱ {formatTime(timeRemaining)}
            </div>
          </div>

          {selectedExam.enable_proctoring && (
            <div style={{ backgroundColor: '#fff3cd', padding: '10px', marginBottom: '20px', borderRadius: '4px' }}>
              Your screen is being monitored for exam integrity.
            </div>
          )}

          <div style={{ display: 'grid', gap: '30px' }}>
            {selectedExam.questions?.map((question, idx) => (
              <div key={question.id} style={{ border: '1px solid #ddd', padding: '15px', borderRadius: '4px' }}>
                <h4>Question {idx + 1} ({question.points} points)</h4>
                <p>{question.question_text}</p>

                {question.question_type === 'multiple_choice' && question.answers && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {question.answers.map((answer, aIdx) => (
                      <label key={answer.id} style={{ display: 'flex', gap: '10px' }}>
                        <input
                          type="radio"
                          name={`q${question.id}`}
                          value={aIdx}
                          checked={answers[question.id] === aIdx}
                          onChange={() => {
                            handleAnswerChange(question.id, aIdx)
                            handleSubmitAnswer(question.id)
                          }}
                        />
                        {answer.answer_text}
                      </label>
                    ))}
                  </div>
                )}

                {question.question_type === 'short_answer' && (
                  <Input
                    value={answers[question.id] || ''}
                    onChange={(e) => {
                      handleAnswerChange(question.id, e.target.value)
                    }}
                    onBlur={() => handleSubmitAnswer(question.id)}
                    placeholder="Your answer"
                  />
                )}
              </div>
            ))}
          </div>

          <div style={{ marginTop: '30px', display: 'flex', gap: '10px' }}>
            <Button onClick={handleEndExam} style={{ backgroundColor: '#dc3545' }}>
              Finish Exam
            </Button>
          </div>
        </div>
      )
    }

    return (
      <div style={{ padding: '20px' }}>
        <h2>Online Exams</h2>
        <div style={{ display: 'grid', gap: '15px' }}>
          {exams.length === 0 ? (
            <p>No exams available</p>
          ) : (
            exams.map(exam => (
              <div
                key={exam.id}
                style={{
                  border: '1px solid #ddd',
                  padding: '15px',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  backgroundColor: '#f8f9fa'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div onClick={() => handleSelectExam(exam)}>
                    <h4>{exam.title}</h4>
                    <p style={{ margin: '5px 0', fontSize: '14px', color: '#666' }}>
                      {exam.subject_title} - {exam.class_title}
                    </p>
                    <p style={{ margin: '5px 0', fontSize: '12px', color: '#999' }}>
                      Duration: {exam.duration_minutes} min | Points: {exam.total_points}
                    </p>
                    {exam.exam_date && (
                      <p style={{ margin: '5px 0', fontSize: '12px' }}>
                         {new Date(exam.exam_date).toLocaleDateString()}
                      </p>
                    )}
                  </div>
                  <Button onClick={handleStartExam} style={{ backgroundColor: '#28a745' }}>
                    Start Exam
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  // Teacher view
  return (
    <div style={{ padding: '20px' }}>
      <h2>Exam Management</h2>
      <p>Use ExamManagementView component for exam creation and monitoring</p>
    </div>
  )
}
