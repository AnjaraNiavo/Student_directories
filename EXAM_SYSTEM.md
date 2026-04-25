

1. **exams** - Stocke les informations générales sur les examens
   - `id`: ID unique
   - `semester_id`, `class_id`, `subject_id`, `teacher_id`: Références aux entités
   - `title`, `description`: Titre et description de l'examen
   - `exam_date`, `start_time`, `end_time`: Horaire de l'examen
   - `duration_minutes`: Durée en minutes
   - `total_points`: Points totaux de l'examen
   - `passing_score`: Score minimum pour réussir
   - `require_screen_capture`: Capture d'écran obligatoire (1/0)
   - `enable_proctoring`: Surveillance activée (1/0)
   - `is_published`: L'examen est publié (1/0)

2. **exam_questions** - Les questions de l'examen
   - `exam_id`: Référence à l'examen
   - `question_text`: Texte de la question
   - `question_type`: 'multiple_choice', 'true_false', 'short_answer'
   - `points`: Points pour cette question
   - `correct_answer_index`: Index de la bonne réponse
   - `shuffle_answers`: Mélanger les réponses (1/0)

3. **exam_answers** - Options de réponse pour les questions
   - `question_id`: Référence à la question
   - `answer_text`: Texte de la réponse
   - `answer_order`: Ordre de la réponse

4. **exam_sessions** - Session d'examen par étudiant
   - `exam_id`: Référence à l'examen
   - `student_id`: Référence à l'étudiant
   - `status`: 'in_progress', 'completed'
   - `started_at`, `ended_at`: Timestamps
   - `ip_address`, `user_agent`: Pour la surveillance

5. **exam_submissions** - Réponses soumises par l'étudiant
   - `session_id`: Référence à la session
   - `question_id`: Référence à la question
   - `student_answer`: Réponse de l'étudiant

6. **screen_captures** - Captures d'écran stockées
   - `session_id`: Référence à la session
   - `filename`: Nom du fichier image
   - `capture_timestamp`: Horodatage de la capture

### Endpoints API

#### Gestion des examens

- **GET /api/exams** - Lister les examens (filtré par rôle)
- **POST /api/exams** - Créer un nouvel examen
- **GET /api/exams/{id}** - Obtenir les détails d'un examen avec questions

#### Gestion des questions

- **POST /api/exams/questions/add** - Ajouter une question à un examen

#### Sessions d'examen

- **POST /api/exams/sessions/start** - Démarrer une session d'examen
- **POST /api/exams/sessions/end** - Terminer une session d'examen
- **POST /api/exams/sessions/answers** - Soumettre une réponse

#### Capture d'écran

- **POST /api/exams/capture-screen** - Télécharger une capture d'écran
- **GET /api/exams/captures** - Récupérer les captures pour surveillance

#### Résultats

- **GET /api/exams/results** - Obtenir les résultats d'un examen

## Flux d'utilisation

### Pour les Professeurs

1. **Créer un examen**
   ```javascript
   POST /api/exams
   {
     "semester_id": 1,
     "class_id": 1,
     "subject_id": 1,
     "teacher_id": 1,
     "title": "Examen de Réseaux",
     "exam_date": "2026-05-15",
     "start_time": "09:00",
     "duration_minutes": 120,
     "total_points": 100,
     "passing_score": 50,
     "require_screen_capture": 1,
     "enable_proctoring": 1
   }
   ```

2. **Ajouter des questions**
   ```javascript
   POST /api/exams/questions/add
   {
     "exam_id": 1,
     "question_text": "Qu'est-ce qu'un protocole TCP?",
     "question_type": "multiple_choice",
     "points": 5,
     "correct_answer_index": 2,
     "options": [
       "Un câble réseau",
       "Un système de fichiers",
       "Un protocole de communication",
       "Un navigateur web"
     ]
   }
   ```

3. **Surveiller les résultats**
   ```javascript
   GET /api/exams/results?exam_id=1
   ```

4. **Visualiser les captures d'écran**
   ```javascript
   GET /api/exams/captures?session_id=1
   ```

### Pour les Étudiants

1. **Voir la liste des examens disponibles**
   ```javascript
   GET /api/exams
   ```

2. **Consulter les détails d'un examen**
   ```javascript
   GET /api/exams/1
   ```

3. **Démarrer une session d'examen**
   ```javascript
   POST /api/exams/sessions/start
   {
     "exam_id": 1,
     "student_id": 1
   }
   ```

4. **Soumettre des réponses**
   ```javascript
   POST /api/exams/sessions/answers
   {
     "session_id": 1,
     "question_id": 1,
     "student_answer": 2
   }
   ```

5. **Terminer l'examen**
   ```javascript
   POST /api/exams/sessions/end
   {
     "session_id": 1
   }
   ```

## Composants React

### ExamsView (Étudiant)

Composant pour les étudiants permettant de:
- Consulter la liste des examens disponibles
- Démarrer un examen
- Répondre aux questions avec compteur de temps
- Voir les captures d'écran en cours (si proctoring activé)
- Terminer l'examen et voir le score

```jsx
import ExamsView from './views/ExamsView.jsx'

<ExamsView 
  role="etudiant" 
  userId={1}
  Button={Button}
  Input={Input}
  Select={Select}
  onError={handleError}
/>
```

### ExamManagementView (Professeur)

Composant pour les professeurs permettant de:
- Créer des examens
- Ajouter des questions
- Publier les examens
- Consulter les résultats
- Analyser les réponses des étudiants

```jsx
import ExamManagementView from './views/ExamManagementView.jsx'

<ExamManagementView 
  role="prof" 
  userId={1}
  Button={Button}
  Input={Input}
  Select={Select}
  onError={handleError}
/>
```

## Sécurité et Surveillance

### Capture d'écran automatique
- Capture toutes les 30 secondes si activée
- Stockée sur le serveur avec horodatage
- Accessible uniquement aux professeurs

### IP et User-Agent
- Enregistrés au démarrage de la session
- Permet de détecter les changements informatiques suspects

### Limite de temps
- Compte à rebours affichée à l'étudiant
- Fin automatique de la session si temps écoulé

## Installation et Utilisation

### 1. Initialiser la base de données

Les tables sont automatiquement créées lors du premier accès si vous utilisez les fichiers SQL:

```bash
sqlite3 storage/app.db < db.sql
# ou pour MySQL/PostgreSQL, utilisez les fichiers correspondants
```

### 2. Intégrer dans l'application existante

Les fichiers sont déjà intégrés dans:
- Backend: `siig-backend/src/exam.php` (inclus in bootstrap.php)
- Frontend: `siig-frontend/src/views/ExamsView.jsx` et `ExamManagementView.jsx`
- Routes: Ajoutées dans `siig-backend/src/router.php`

### 3. Intégrer les composants React

Dans votre fichier principal (App.jsx):

```jsx
import ExamsView from './views/ExamsView.jsx'
import ExamManagementView from './views/ExamManagementView.jsx'

// Pour les étudiants
case 'exams':
  return <ExamsView role={role} userId={userId} ... />

// Pour les professeurs
case 'exam-management':
  return <ExamManagementView role={role} userId={userId} ... />
```

### 4. Configurer le stockage des captures

Assurez-vous que le répertoire existe:

```bash
mkdir -p siig-backend/storage/screens
chmod 755 siig-backend/storage/screens
```

## Personnalisation

### Modifier le type de questions

Ajouter dans `exam_questions`:
```sql
question_type TEXT NOT NULL DEFAULT 'multiple_choice'
-- Peut être: 'multiple_choice', 'true_false', 'short_answer', 'essay', 'matching', etc.
```

### Désactiver/Activer la capture d'écran

Au niveau de l'examen:
```javascript
{
  "require_screen_capture": 0,  // Désactiver captures
  "enable_proctoring": 0         // Désactiver surveillance
}
```

## Limitations connues

1. La capture d'écran basique ne fonctionne que sur le navigateur (pas de système d'exploitation complet)
2. Nécessite une librairie JS comme `html2canvas` ou `screenshot-web`
3. Les réponses essais (texte libre) doivent être corrigées manuellement
4. Pas de support pour les images dans les questions (à ajouter)

## Améliorations futures

- [ ] Support des images dans les questions
- [ ] Questions de type "Matching" (appariement)
- [ ] Questions avec éditeur de code
- [ ] Détection d'onglets/fenêtres multiples
- [ ] Enregistrement du temps par question
- [ ] Export des résultats en PDF/Excel
- [ ] Analyse des réponses par difficulté
- [ ] Correction automatique pour certains types
- [ ] Support des examens adaptatifs
- [ ] Intégration de caméra pour surveillance vidéo

## Support et Dépannage

### L'examen ne démarre pas
- Vérifier que l'examen est publié (`is_published = 1`)
- Vérifier que la date/heure actuelle est dans la fenêtre d'examen

### Les captures ne sont pas stockées
- Vérifier la permission du répertoire `storage/screens/`
- Vérifier que `require_screen_capture = 1` pour l'examen

### Les scores sont incorrects
- Vérifier que `correct_answer_index` est correctement défini
- Refaire le calcul avec la fonction `calculate_exam_score()`

