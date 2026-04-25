import React, { useEffect, useState } from 'react'
import { apiGet, apiPost, apiDelete } from '../api.js'

export default function ExamManagementView({ role, Button, Input, Select, onError, userId }) {
  const [exams, setExams] = useState([])
  const [semesters, setSemesters] = useState([])
  const [classes, setClasses] = useState([])
  const [subjects, setSubjects] = useState([])
  const [loading, setLoading] = useState(false)
  const [selectedExam, setSelectedExam] = useState(null)
  const [tab, setTab] = useState('list') // list, edit, questions, results

  // Form states
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [semesterId, setSemesterId] = useState('')
  const [classId, setClassId] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [durationMinutes, setDurationMinutes] = useState('120')
  const [totalPoints, setTotalPoints] = useState('100')
  const [passingScore, setPassingScore] = useState('50')
  const [requireScreenCapture, setRequireScreenCapture] = useState(true)
  const [enableProctoring, setEnableProctoring] = useState(true)
  const [examDate, setExamDate] = useState('')
  const [startTime, setStartTime] = useState('')

  // Question form states
  const [questionText, setQuestionText] = useState('')
  const [questionType, setQuestionType] = useState('multiple_choice')
  const [points, setPoints] = useState('1')
  const [correctAnswerIndex, setCorrectAnswerIndex] = useState('0')
  const [options, setOptions] = useState(['', '', '', ''])

  // Results
  const [results, setResults] = useState([])

  const isTeacher = role === 'prof' || role === 'admin'

  useEffect(() => {
    if (!isTeacher) return
    loadData()
  }, [role])

  const loadData = async () => {
    try {
      setLoading(true)
      const [examsResp, semetersResp, classesResp, subjectsResp] = await Promise.all([
        apiGet('/api/exams'),
        apiGet('/api/semesters'),
        apiGet('/api/classes'),
        apiGet('/api/subjects')
      ])

      setExams(examsResp.items || [])
      setSemesters(semetersResp.items || [])
      setClasses(classesResp.items || [])
      setSubjects(subjectsResp.items || [])
    } catch (err) {
      onError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateExam = async () => {
    try {
      const resp = await apiPost('/api/exams', {
        semester_id: semesterId,
        class_id: classId,
        subject_id: subjectId,
        teacher_id: userId,
        title,
        description,
        exam_date: examDate,
        start_time: startTime,
        duration_minutes: parseInt(durationMinutes),
        total_points: parseFloat(totalPoints),
        passing_score: parseFloat(passingScore),
        require_screen_capture: requireScreenCapture ? 1 : 0,
        enable_proctoring: enableProctoring ? 1 : 0
      })

      if (resp.id) {
        onError('Exam created successfully!')
        resetForm()
        loadData()
        setTab('list')
      }
    } catch (err) {
      onError(err.message)
    }
  }

  const handleAddQuestion = async () => {
    try {
      const resp = await apiPost('/api/exams/questions/add', {
        exam_id: selectedExam.id,
        question_text: questionText,
        question_type: questionType,
        points: parseFloat(points),
        correct_answer_index: parseInt(correctAnswerIndex),
        options: options.filter(o => o.trim() !== '')
      })

      if (resp.question_id) {
        onError('Question added!')
        resetQuestionForm()
        // Reload exam details
        const resp = await apiGet('/api/exams/' + selectedExam.id, { exam_id: selectedExam.id })
        setSelectedExam(resp)
      }
    } catch (err) {
      onError(err.message)
    }
  }

  const handleLoadResults = async (examId) => {
    try {
      const resp = await apiGet('/api/exams/results', { exam_id: examId })
      setResults(resp.items || [])
      setTab('results')
    } catch (err) {
      onError(err.message)
    }
  }

  const resetForm = () => {
    setTitle('')
    setDescription('')
    setSemesterId('')
    setClassId('')
    setSubjectId('')
    setDurationMinutes('120')
    setTotalPoints('100')
    setPassingScore('50')
    setRequireScreenCapture(true)
    setEnableProctoring(true)
    setExamDate('')
    setStartTime('')
  }

  const resetQuestionForm = () => {
    setQuestionText('')
    setQuestionType('multiple_choice')
    setPoints('1')
    setCorrectAnswerIndex('0')
    setOptions(['', '', '', ''])
  }

  if (!isTeacher) {
    return <div>Access denied. Teachers only.</div>
  }

  return (
    <div style={{ padding: '20px' }}>
      <h2>Exam Management</h2>

      {/* Navigation tabs */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', borderBottom: '2px solid #ddd', paddingBottom: '10px' }}>
        <Button
          onClick={() => setTab('list')}
          style={{
            backgroundColor: tab === 'list' ? '#007bff' : '#6c757d',
            border: 'none',
            padding: '10px 20px'
          }}
        >
          List Exams
        </Button>
        <Button
          onClick={() => setTab('create')}
          style={{
            backgroundColor: tab === 'create' ? '#007bff' : '#6c757d',
            border: 'none',
            padding: '10px 20px'
          }}
        >
          Create Exam
        </Button>
      </div>

      {/* List Exams Tab */}
      {tab === 'list' && (
        <div>
          <h3>My Exams</h3>
          {loading ? (
            <p>Loading...</p>
          ) : exams.length === 0 ? (
            <p>No exams yet</p>
          ) : (
            <div style={{ display: 'grid', gap: '15px' }}>
              {exams.map(exam => (
                <div
                  key={exam.id}
                  style={{
                    border: '1px solid #ddd',
                    padding: '15px',
                    borderRadius: '4px',
                    backgroundColor: '#f8f9fa'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h4>{exam.title}</h4>
                      <p style={{ fontSize: '14px', color: '#666', margin: '5px 0' }}>
                        Questions: {exam.question_count || 0} | Duration: {exam.duration_minutes} min | Points: {exam.total_points}
                      </p>
                      <p style={{ fontSize: '12px', color: '#999', margin: '5px 0' }}>
                        Published: {exam.is_published ? 'Yes' : 'No'} | Screen Capture: {exam.require_screen_capture ? 'Yes' : 'No'}
                      </p>
                    </div>
                    <div style={{ display: 'flex', gap: '10px' }}>
                      <Button
                        onClick={() => {
                          setSelectedExam(exam)
                          setTab('questions')
                        }}
                        style={{ backgroundColor: '#17a2b8' }}
                      >
                        Edit Questions
                      </Button>
                      <Button
                        onClick={() => handleLoadResults(exam.id)}
                        style={{ backgroundColor: '#28a745' }}
                      >
                        View Results
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create Exam Tab */}
      {tab === 'create' && (
        <div style={{ maxWidth: '600px' }}>
          <h3>Create New Exam</h3>
          <div style={{ display: 'grid', gap: '15px' }}>
            <Input
              placeholder="Exam Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <textarea
              placeholder="Description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{ padding: '10px', borderRadius: '4px', border: '1px solid #ddd' }}
              rows="4"
            />

            <Select value={semesterId} onChange={(e) => setSemesterId(e.target.value)}>
              <option value="">Select Semester</option>
              {semesters.map(s => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </Select>

            <Select value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Select Class</option>
              {classes.map(c => (
                <option key={c.id} value={c.id}>{c.title}</option>
              ))}
            </Select>

            <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">Select Subject</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.title}</option>
              ))}
            </Select>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <Input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
              <Input
                type="number"
                placeholder="Duration (minutes)"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
              />
              <Input
                type="number"
                placeholder="Total Points"
                value={totalPoints}
                onChange={(e) => setTotalPoints(e.target.value)}
              />
              <Input
                type="number"
                placeholder="Passing Score"
                value={passingScore}
                onChange={(e) => setPassingScore(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', gap: '15px' }}>
              <label style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={requireScreenCapture}
                  onChange={(e) => setRequireScreenCapture(e.target.checked)}
                />
                Require Screen Capture
              </label>
              <label style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={enableProctoring}
                  onChange={(e) => setEnableProctoring(e.target.checked)}
                />
                Enable Proctoring
              </label>
            </div>

            <Button onClick={handleCreateExam} style={{ backgroundColor: '#28a745' }}>
              Create Exam
            </Button>
          </div>
        </div>
      )}

      {/* Questions Tab */}
      {tab === 'questions' && selectedExam && (
        <div>
          <h3>Edit Questions - {selectedExam.title}</h3>

          <div style={{ marginBottom: '30px', borderTop: '2px solid #ddd', paddingTop: '20px' }}>
            <h4>Add New Question</h4>
            <div style={{ display: 'grid', gap: '15px', maxWidth: '600px' }}>
              <textarea
                placeholder="Question Text"
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                style={{ padding: '10px', borderRadius: '4px', border: '1px solid #ddd' }}
                rows="3"
              />

              <Select value={questionType} onChange={(e) => setQuestionType(e.target.value)}>
                <option value="multiple_choice">Multiple Choice</option>
                <option value="true_false">True/False</option>
                <option value="short_answer">Short Answer</option>
              </Select>

              <Input
                type="number"
                placeholder="Points"
                value={points}
                onChange={(e) => setPoints(e.target.value)}
              />

              {questionType === 'multiple_choice' && (
                <>
                  <div>
                    <label style={{ display: 'block', marginBottom: '10px' }}>Answer Options:</label>
                    {options.map((opt, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '10px', marginBottom: '10px', alignItems: 'center' }}>
                        <input
                          type="radio"
                          name="correct"
                          checked={parseInt(correctAnswerIndex) === idx}
                          onChange={() => setCorrectAnswerIndex(String(idx))}
                        />
                        <Input
                          placeholder={`Option ${idx + 1}`}
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...options]
                            newOpts[idx] = e.target.value
                            setOptions(newOpts)
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </>
              )}

              <Button onClick={handleAddQuestion} style={{ backgroundColor: '#17a2b8' }}>
                Add Question
              </Button>
            </div>
          </div>

          {/* Display existing questions */}
          <div style={{ marginTop: '30px' }}>
            <h4>Questions ({selectedExam.questions?.length || 0})</h4>
            {selectedExam.questions?.map((q, idx) => (
              <div
                key={q.id}
                style={{
                  border: '1px solid #ddd',
                  padding: '15px',
                  marginBottom: '15px',
                  borderRadius: '4px',
                  backgroundColor: '#f1f3f5'
                }}
              >
                <h5>Q{idx + 1}: {q.question_text} ({q.points} pts)</h5>
                {q.answers && (
                  <ul style={{ marginLeft: '20px' }}>
                    {q.answers.map((a, aIdx) => (
                      <li key={a.id}>{a.answer_text}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <Button
            onClick={() => {
              setSelectedExam(null)
              setTab('list')
            }}
            style={{ backgroundColor: '#6c757d', marginTop: '20px' }}
          >
            Back to List
          </Button>
        </div>
      )}

      {/* Results Tab */}
      {tab === 'results' && (
        <div>
          <h3>Exam Results</h3>
          {results.length === 0 ? (
            <p>No results yet</p>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8f9fa', borderBottom: '2px solid #ddd' }}>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Student</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Score</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Status</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Started</th>
                  <th style={{ padding: '10px', textAlign: 'left' }}>Ended</th>
                </tr>
              </thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.session_id} style={{ borderBottom: '1px solid #ddd' }}>
                    <td style={{ padding: '10px' }}>{r.first_name} {r.last_name}</td>
                    <td style={{ padding: '10px', fontWeight: 'bold' }}>{r.score}</td>
                    <td style={{ padding: '10px' }}>
                      <span style={{
                        backgroundColor: r.score >= 50 ? '#d4edda' : '#f8d7da',
                        color: r.score >= 50 ? '#155724' : '#721c24',
                        padding: '5px 10px',
                        borderRadius: '4px'
                      }}>
                        {r.score >= 50 ? 'Pass' : 'Fail'}
                      </span>
                    </td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{new Date(r.started_at).toLocaleString()}</td>
                    <td style={{ padding: '10px', fontSize: '12px' }}>{r.ended_at ? new Date(r.ended_at).toLocaleString() : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <Button
            onClick={() => setTab('list')}
            style={{ backgroundColor: '#6c757d', marginTop: '20px' }}
          >
            Back to List
          </Button>
        </div>
      )}
    </div>
  )
}
