# Faz 1 · Veritabanı ER diyagramı

106 uygulama tablosu. Kaynak şemadan npm run db:diagram ile üretilir.

```mermaid
erDiagram
    accounts {
        uuid id PK
        uuid user_id FK
        text account_id
        text provider_id
        text password
        text access_token
        text refresh_token
        text id_token
        text scope
        timestamp access_token_expires_at
        timestamp refresh_token_expires_at
        timestamp created_at
        timestamp updated_at
    }
    ai_assessment_scores {
        uuid id PK
        uuid event_id FK
        uuid assessment_id FK
        uuid criterion_id FK
        numeric score
        text reason
        text quote
    }
    ai_assessments {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid rule_version_id FK
        uuid requested_by FK
        integer attempts
        text input_hash
        text state
        timestamp lease_until
        text model
        numeric score
        text summary
        jsonb flags
        text github_state
        text error_code
        timestamp created_at
        timestamp completed_at
    }
    ai_usage {
        date day PK
        integer requests
    }
    announcement_roles {
        uuid id PK
        uuid event_id FK
        uuid announcement_id FK
        text role
    }
    announcements {
        uuid id PK
        uuid event_id FK
        uuid author_id FK
        text title
        text body
        timestamp publish_at
        boolean email_enabled
        boolean public
    }
    application_answers {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid field_id FK
        jsonb value
    }
    applications {
        uuid id PK
        uuid event_id FK
        uuid form_version_id FK
        uuid category_id FK
        uuid student_id FK
        uuid user_id FK
        text email
        text delivery_ciphertext
        text full_name
        text phone
        uuid department_id FK
        integer class_year
        numeric gpa
        numeric extracted_gpa
        uuid transcript_id FK
        timestamp ai_consent_at
        timestamp email_verified_at
        timestamp submitted_at
        timestamp updated_at
        text status
    }
    archive_publications {
        uuid id PK
        uuid event_id FK
        uuid theme_version_id FK
        uuid published_by FK
        jsonb snapshot
        timestamp published_at
    }
    attendance {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid user_id FK
        uuid window_id FK
        text status
        text source
        timestamp recorded_at
    }
    attendance_changes {
        uuid id PK
        uuid event_id FK
        uuid attendance_id FK
        uuid actor_id FK
        text previous_status
        text new_status
        text reason
        timestamp changed_at
    }
    attendance_windows {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid opened_by FK
        timestamp opens_at
        timestamp expires_at
        timestamp revoked_at
    }
    audit_entries {
        uuid id PK
        uuid event_id FK
        uuid actor_id FK
        text action
        text resource_type
        text resource_id
        text reason
        timestamp created_at
    }
    auth_tokens {
        uuid id PK
        uuid user_id FK
        text email
        text purpose
        text token_hash
        timestamp expires_at
        timestamp consumed_at
        timestamp created_at
    }
    award_categories {
        uuid id PK
        uuid event_id FK
        text name
        text kind
        text tie_break_rule
        timestamp public_vote_starts_at
        timestamp public_vote_ends_at
        timestamp results_at
    }
    award_results {
        uuid id PK
        uuid event_id FK
        uuid award_id FK
        uuid game_id FK
        integer rank
        numeric total_score
        timestamp published_at
    }
    budget_categories {
        uuid id PK
        uuid event_id FK
        uuid budget_id FK
        text label
        text direction
    }
    budget_entries {
        uuid id PK
        uuid event_id FK
        uuid category_id FK
        uuid payout_id FK
        uuid sponsor_id FK
        text description
        bigint amount_minor
        timestamp booked_at
    }
    budgets {
        uuid id PK
        uuid event_id FK
        text currency
        bigint planned_minor
    }
    candidate_reviews {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid rule_version_id FK
        uuid organizer_id FK
        text private_note
        timestamp completed_at
    }
    candidate_scores {
        uuid id PK
        uuid event_id FK
        uuid review_id FK
        uuid criterion_id FK
        numeric score
    }
    catering_plans {
        uuid id PK
        uuid event_id FK
        text label
        timestamp scheduled_at
        integer servings
        text notes
    }
    certificate_templates {
        uuid id PK
        uuid event_id FK
        text kind
        integer version
        text label
        jsonb layout
        numeric attendance_min
        integer minimum_minutes
    }
    certificates {
        uuid id PK
        uuid event_id FK
        uuid template_id FK
        uuid user_id FK
        uuid award_result_id FK
        uuid file_id FK
        text verification_code
        text display_name
        timestamp issued_at
        timestamp revoked_at
        uuid revoked_by FK
        text revocation_reason
    }
    creative_fields {
        uuid id PK
        uuid event_id FK
        uuid rule_version_id FK
        text label
        text kind
        boolean required
        integer position
        timestamp deadline
    }
    creative_inputs {
        uuid id PK
        uuid event_id FK
        uuid field_id FK
        uuid user_id FK
        text value
        timestamp updated_at
    }
    departments {
        uuid id PK
        uuid faculty_id FK
        text code
        text name
        boolean active
    }
    devlog_posts {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid author_id FK
        text title
        text body
        timestamp created_at
    }
    email_attempts {
        uuid id PK
        uuid event_id FK
        uuid message_id FK
        integer attempt
        boolean success
        text provider_id
        text error_code
        timestamp attempted_at
    }
    email_templates {
        uuid id PK
        uuid event_id FK
        text key
        integer version
        text subject
        text body
        boolean active
    }
    event_categories {
        uuid id PK
        uuid event_id FK
        text code
        text label
        integer capacity
    }
    event_faqs {
        uuid id PK
        uuid event_id FK
        text question
        text answer
        integer position
    }
    event_people {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        text role_label
        text public_name
        text bio
        text photo_key
        integer position
    }
    event_phases {
        uuid id PK
        uuid event_id FK
        text kind
        timestamp starts_at
        timestamp ends_at
        boolean visible
    }
    event_roles {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        text role
        timestamp revoked_at
    }
    event_rule_versions {
        uuid id PK
        uuid event_id FK
        integer version
        numeric attendance_threshold
        integer invite_hours
        timestamp published_at
    }
    event_theme_publications {
        uuid id PK
        uuid event_id FK
        uuid theme_version_id FK
        timestamp published_at
    }
    events {
        uuid id PK
        text slug
        text title
        integer year
        text description
        text location
        text contact_email
        text rules
        text timezone
        text status
        timestamp selection_finalized_at
        uuid selection_finalized_by FK
        uuid copied_from_id FK
        timestamp created_at
    }
    faculties {
        uuid id PK
        text code
        text name
        boolean active
    }
    files {
        uuid id PK
        uuid event_id FK
        uuid owner_id FK
        text storage_key
        text original_name
        text mime_type
        bigint bytes
        text sha256
        text access
        text scan_state
        timestamp uploaded_at
        timestamp expires_at
    }
    form_fields {
        uuid id PK
        uuid event_id FK
        uuid form_version_id FK
        text key
        text label
        text field_type
        boolean required
        integer position
    }
    form_options {
        uuid id PK
        uuid event_id FK
        uuid form_field_id FK
        text value
        text label
        integer position
    }
    form_versions {
        uuid id PK
        uuid event_id FK
        integer version
        timestamp published_at
    }
    game_publications {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        uuid submission_id FK
        uuid approved_by FK
        timestamp published_at
        text game_entry_path
    }
    games {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        text slug
        text title
    }
    inventory_allocations {
        uuid id PK
        uuid event_id FK
        uuid inventory_id FK
        uuid team_id FK
        integer quantity
        timestamp allocated_at
        timestamp returned_at
    }
    inventory_items {
        uuid id PK
        uuid event_id FK
        text name
        integer quantity
        text description
    }
    invitations {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid decision_id FK
        timestamp expires_at
        text status
        timestamp issued_at
        timestamp responded_at
    }
    jam_deadline_changes {
        uuid id PK
        uuid event_id FK
        uuid jam_id FK
        uuid actor_id FK
        timestamp previous_deadline
        timestamp new_deadline
        text reason
        timestamp changed_at
    }
    jam_settings {
        uuid id PK
        uuid event_id FK
        text theme
        timestamp reveal_at
        timestamp deadline
        text rules
    }
    jury_assignments {
        uuid id PK
        uuid event_id FK
        uuid juror_id FK
        uuid selection_id FK
        uuid rubric_id FK
    }
    jury_criteria {
        uuid id PK
        uuid event_id FK
        uuid rubric_id FK
        text label
        numeric weight
        numeric min_score
        numeric max_score
    }
    jury_reviews {
        uuid id PK
        uuid event_id FK
        uuid assignment_id FK
        text feedback
        timestamp finalized_at
        timestamp updated_at
    }
    jury_rubrics {
        uuid id PK
        uuid event_id FK
        uuid award_id FK
        integer version
        timestamp published_at
    }
    jury_scores {
        uuid id PK
        uuid event_id FK
        uuid review_id FK
        uuid criterion_id FK
        numeric score
    }
    jury_selections {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        uuid submission_id FK
        uuid selected_by FK
        timestamp selected_at
    }
    media_albums {
        uuid id PK
        uuid event_id FK
        text name
        text description
        text visibility
    }
    media_assets {
        uuid id PK
        uuid event_id FK
        uuid post_id FK
        uuid file_id FK
        integer position
    }
    media_comments {
        uuid id PK
        uuid event_id FK
        uuid post_id FK
        uuid user_id FK
        text body
        boolean hidden
        timestamp created_at
    }
    media_likes {
        uuid id PK
        uuid event_id FK
        uuid post_id FK
        uuid user_id FK
    }
    media_posts {
        uuid id PK
        uuid event_id FK
        uuid album_id FK
        uuid author_id FK
        text caption
        text visibility
        text state
        timestamp created_at
    }
    media_reports {
        uuid id PK
        uuid event_id FK
        uuid post_id FK
        uuid comment_id FK
        uuid reporter_id FK
        text reason
        text status
        uuid moderator_id FK
        timestamp resolved_at
    }
    media_tags {
        uuid id PK
        uuid event_id FK
        uuid post_id FK
        uuid user_id FK
        uuid team_id FK
    }
    notifications {
        uuid id PK
        uuid event_id FK
        uuid user_id FK
        uuid announcement_id FK
        text kind
        text body
        timestamp visible_at
        timestamp read_at
    }
    organizer_tasks {
        uuid id PK
        uuid event_id FK
        uuid assigned_to FK
        text title
        text description
        text state
        timestamp due_at
    }
    outbox_messages {
        uuid id PK
        uuid event_id FK
        uuid invitation_id FK
        uuid template_id FK
        text recipient
        text kind
        text dedupe_key
        jsonb payload
        timestamp available_at
        timestamp sent_at
        text state
    }
    payouts {
        uuid id PK
        uuid event_id FK
        uuid assignment_id FK
        uuid rate_id FK
        integer version
        integer approved_minutes
        bigint hourly_rate_minor
        bigint amount_minor
        text currency
        uuid approved_by FK
        timestamp approved_at
        text status
        timestamp paid_at
        text note
        text correction_reason
    }
    public_votes {
        uuid id PK
        uuid event_id FK
        uuid award_id FK
        uuid user_id FK
        uuid game_id FK
        timestamp cast_at
    }
    reminder_rules {
        uuid id PK
        uuid event_id FK
        uuid phase_id FK
        text trigger_kind
        integer minutes_before
        boolean enabled
    }
    retention_policies {
        uuid id PK
        uuid event_id FK
        text category
        integer retain_days
    }
    selection_criteria {
        uuid id PK
        uuid event_id FK
        uuid rule_version_id FK
        text label
        numeric weight
        numeric min_score
        numeric max_score
    }
    selection_decisions {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid actor_id FK
        text status
        integer rank
        numeric total_score
        uuid rule_version_id FK
        text reason
        timestamp decided_at
    }
    selection_rule_versions {
        uuid id PK
        uuid event_id FK
        integer version
        integer class_bonus
        integer rejection_bonus
        text tie_break
        jsonb class_priority_years
        boolean previous_rejection_priority
        timestamp published_at
    }
    sessions {
        uuid id PK
        uuid user_id FK
        text token
        timestamp expires_at
        text ip_address
        text user_agent
        timestamp created_at
        timestamp updated_at
    }
    sign_in_limits {
        text key PK
        integer hits
        timestamp expires_at
    }
    sponsors {
        uuid id PK
        uuid event_id FK
        text name
        text category
        text url
        uuid logo_id FK
        bigint cash_minor
        text in_kind_description
        text currency
    }
    storage_quotas {
        uuid id PK
        uuid event_id FK
        bigint max_bytes
        bigint used_bytes
    }
    student_email_domains {
        uuid id PK
        text domain
        boolean active
    }
    student_identities {
        uuid id PK
        text student_number_hash
        text student_number_ciphertext
    }
    student_verifications {
        uuid id PK
        uuid event_id FK
        uuid application_id FK
        uuid reviewer_id FK
        uuid evidence_id FK
        text status
        text reason
        timestamp reviewed_at
    }
    submission_assets {
        uuid id PK
        uuid event_id FK
        uuid submission_id FK
        uuid file_id FK
        text kind
        integer position
    }
    submission_members {
        uuid id PK
        uuid event_id FK
        uuid submission_id FK
        uuid user_id FK
        text public_name
        text contribution
    }
    submission_technologies {
        uuid id PK
        uuid event_id FK
        uuid submission_id FK
        text name
    }
    submissions {
        uuid id PK
        uuid event_id FK
        uuid game_id FK
        uuid author_id FK
        integer version
        text title
        text description
        text genre
        text engine
        text instructions
        text github_url
        text download_url
        text video_url
        uuid cover_id FK
        uuid artifact_id FK
        timestamp submitted_at
    }
    support_messages {
        uuid id PK
        uuid event_id FK
        uuid request_id FK
        uuid author_id FK
        text body
        timestamp created_at
    }
    support_requests {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid requester_id FK
        uuid responder_id FK
        text subject
        text status
        timestamp created_at
    }
    system_roles {
        uuid id PK
        uuid user_id FK
        text role
    }
    team_category_rules {
        uuid id PK
        uuid event_id FK
        uuid team_rule_id FK
        uuid category_id FK
        integer per_team
    }
    team_changes {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid user_id FK
        uuid actor_id FK
        text action
        text reason
        timestamp changed_at
    }
    team_generations {
        uuid id PK
        uuid event_id FK
        uuid team_rule_id FK
        uuid actor_id FK
        text random_seed
        text state
        timestamp created_at
    }
    team_members {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid user_id FK
        uuid category_id FK
        text role_label
        timestamp joined_at
        timestamp left_at
    }
    team_rules {
        uuid id PK
        uuid event_id FK
        uuid rule_version_id FK
        integer team_count
        integer team_size
    }
    team_tasks {
        uuid id PK
        uuid event_id FK
        uuid team_id FK
        uuid assigned_to FK
        text title
        text description
        text status
        timestamp due_at
    }
    teams {
        uuid id PK
        uuid event_id FK
        uuid generation_id FK
        text slug
        text name
        text description
        uuid logo_id FK
        text github_url
    }
    theme_versions {
        uuid id PK
        uuid event_id FK
        integer version
        text label
        text logo_key
        text cover_key
        text background_key
        jsonb palette
        text font_key
        jsonb homepage_layout
        timestamp published_at
    }
    training_answers {
        uuid id PK
        uuid event_id FK
        uuid question_id FK
        uuid author_id FK
        text body
        timestamp created_at
    }
    training_assignments {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid instructor_id FK
        text role
    }
    training_feedback {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid author_id FK
        integer rating
        text comment
    }
    training_materials {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid author_id FK
        text label
        uuid file_id FK
        text url
    }
    training_questions {
        uuid id PK
        uuid event_id FK
        uuid session_id FK
        uuid author_id FK
        text body
        timestamp created_at
    }
    training_rates {
        uuid id PK
        uuid event_id FK
        uuid assignment_id FK
        bigint rate_minor
        text currency
        timestamp effective_at
    }
    training_sessions {
        uuid id PK
        uuid event_id FK
        text title
        text description
        text location
        timestamp starts_at
        timestamp ends_at
        integer planned_minutes
        integer actual_minutes
    }
    users {
        uuid id PK
        text email
        text name
        boolean email_verified
        boolean active
        text image
        timestamp created_at
        timestamp updated_at
    }
    verifications {
        uuid id PK
        text identifier
        text value
        timestamp expires_at
        timestamp created_at
        timestamp updated_at
    }
    workspace_allocations {
        uuid id PK
        uuid event_id FK
        uuid workspace_id FK
        uuid team_id FK
        timestamp starts_at
        timestamp ends_at
    }
    workspaces {
        uuid id PK
        uuid event_id FK
        text name
        text location
        integer capacity
    }
    users ||--o{ accounts : "user_id -> id"
    events ||--o{ ai_assessment_scores : "event_id -> id"
    ai_assessments ||--o{ ai_assessment_scores : "event_id,assessment_id -> event_id,id"
    selection_criteria ||--o{ ai_assessment_scores : "event_id,criterion_id -> event_id,id"
    events ||--o{ ai_assessments : "event_id -> id"
    users |o--o{ ai_assessments : "requested_by -> id"
    applications ||--o{ ai_assessments : "event_id,application_id -> event_id,id"
    selection_rule_versions ||--o{ ai_assessments : "event_id,rule_version_id -> event_id,id"
    events ||--o{ announcement_roles : "event_id -> id"
    announcements ||--o{ announcement_roles : "event_id,announcement_id -> event_id,id"
    events ||--o{ announcements : "event_id -> id"
    users ||--o{ announcements : "author_id -> id"
    events ||--o{ application_answers : "event_id -> id"
    applications ||--o{ application_answers : "event_id,application_id -> event_id,id"
    form_fields ||--o{ application_answers : "event_id,field_id -> event_id,id"
    events ||--o{ applications : "event_id -> id"
    student_identities ||--o{ applications : "student_id -> id"
    users |o--o{ applications : "user_id -> id"
    departments ||--o{ applications : "department_id -> id"
    form_versions ||--o{ applications : "event_id,form_version_id -> event_id,id"
    event_categories ||--o{ applications : "event_id,category_id -> event_id,id"
    files ||--o{ applications : "event_id,transcript_id -> event_id,id"
    events ||--o{ archive_publications : "event_id -> id"
    users ||--o{ archive_publications : "published_by -> id"
    theme_versions ||--o{ archive_publications : "event_id,theme_version_id -> event_id,id"
    events ||--o{ attendance : "event_id -> id"
    users ||--o{ attendance : "user_id -> id"
    training_sessions ||--o{ attendance : "event_id,session_id -> event_id,id"
    attendance_windows |o--o{ attendance : "event_id,window_id -> event_id,id"
    attendance_windows |o--o{ attendance : "session_id,window_id -> session_id,id"
    events ||--o{ attendance_changes : "event_id -> id"
    users ||--o{ attendance_changes : "actor_id -> id"
    attendance ||--o{ attendance_changes : "event_id,attendance_id -> event_id,id"
    events ||--o{ attendance_windows : "event_id -> id"
    users ||--o{ attendance_windows : "opened_by -> id"
    training_sessions ||--o{ attendance_windows : "event_id,session_id -> event_id,id"
    events |o--o{ audit_entries : "event_id -> id"
    users |o--o{ audit_entries : "actor_id -> id"
    users |o--o{ auth_tokens : "user_id -> id"
    events ||--o{ award_categories : "event_id -> id"
    events ||--o{ award_results : "event_id -> id"
    award_categories ||--o{ award_results : "event_id,award_id -> event_id,id"
    games ||--o{ award_results : "event_id,game_id -> event_id,id"
    events ||--o{ budget_categories : "event_id -> id"
    budgets ||--o{ budget_categories : "event_id,budget_id -> event_id,id"
    events ||--o{ budget_entries : "event_id -> id"
    budget_categories ||--o{ budget_entries : "event_id,category_id -> event_id,id"
    payouts |o--o{ budget_entries : "event_id,payout_id -> event_id,id"
    sponsors |o--o{ budget_entries : "event_id,sponsor_id -> event_id,id"
    events ||--o{ budgets : "event_id -> id"
    events ||--o{ candidate_reviews : "event_id -> id"
    users ||--o{ candidate_reviews : "organizer_id -> id"
    applications ||--o{ candidate_reviews : "event_id,application_id -> event_id,id"
    selection_rule_versions ||--o{ candidate_reviews : "event_id,rule_version_id -> event_id,id"
    events ||--o{ candidate_scores : "event_id -> id"
    candidate_reviews ||--o{ candidate_scores : "event_id,review_id -> event_id,id"
    selection_criteria ||--o{ candidate_scores : "event_id,criterion_id -> event_id,id"
    events ||--o{ catering_plans : "event_id -> id"
    events ||--o{ certificate_templates : "event_id -> id"
    events ||--o{ certificates : "event_id -> id"
    users ||--o{ certificates : "user_id -> id"
    users |o--o{ certificates : "revoked_by -> id"
    certificate_templates ||--o{ certificates : "event_id,template_id -> event_id,id"
    award_results |o--o{ certificates : "event_id,award_result_id -> event_id,id"
    files |o--o{ certificates : "event_id,file_id -> event_id,id"
    events ||--o{ creative_fields : "event_id -> id"
    event_rule_versions ||--o{ creative_fields : "event_id,rule_version_id -> event_id,id"
    events ||--o{ creative_inputs : "event_id -> id"
    users ||--o{ creative_inputs : "user_id -> id"
    creative_fields ||--o{ creative_inputs : "event_id,field_id -> event_id,id"
    faculties ||--o{ departments : "faculty_id -> id"
    events ||--o{ devlog_posts : "event_id -> id"
    users ||--o{ devlog_posts : "author_id -> id"
    teams ||--o{ devlog_posts : "event_id,team_id -> event_id,id"
    events ||--o{ email_attempts : "event_id -> id"
    outbox_messages ||--o{ email_attempts : "event_id,message_id -> event_id,id"
    events ||--o{ email_templates : "event_id -> id"
    events ||--o{ event_categories : "event_id -> id"
    events ||--o{ event_faqs : "event_id -> id"
    events ||--o{ event_people : "event_id -> id"
    users ||--o{ event_people : "user_id -> id"
    events ||--o{ event_phases : "event_id -> id"
    events ||--o{ event_roles : "event_id -> id"
    users ||--o{ event_roles : "user_id -> id"
    events ||--o{ event_rule_versions : "event_id -> id"
    events ||--o{ event_theme_publications : "event_id -> id"
    theme_versions ||--o{ event_theme_publications : "event_id,theme_version_id -> event_id,id"
    users |o--o{ events : "selection_finalized_by -> id"
    events |o--o{ events : "copied_from_id -> id"
    events ||--o{ files : "event_id -> id"
    users |o--o{ files : "owner_id -> id"
    events ||--o{ form_fields : "event_id -> id"
    form_versions ||--o{ form_fields : "event_id,form_version_id -> event_id,id"
    events ||--o{ form_options : "event_id -> id"
    form_fields ||--o{ form_options : "event_id,form_field_id -> event_id,id"
    events ||--o{ form_versions : "event_id -> id"
    events ||--o{ game_publications : "event_id -> id"
    users ||--o{ game_publications : "approved_by -> id"
    games ||--o{ game_publications : "event_id,game_id -> event_id,id"
    submissions ||--o{ game_publications : "event_id,submission_id -> event_id,id"
    submissions ||--o{ game_publications : "game_id,submission_id -> game_id,id"
    events ||--o{ games : "event_id -> id"
    teams ||--o{ games : "event_id,team_id -> event_id,id"
    events ||--o{ inventory_allocations : "event_id -> id"
    inventory_items ||--o{ inventory_allocations : "event_id,inventory_id -> event_id,id"
    teams ||--o{ inventory_allocations : "event_id,team_id -> event_id,id"
    events ||--o{ inventory_items : "event_id -> id"
    events ||--o{ invitations : "event_id -> id"
    applications ||--o{ invitations : "event_id,application_id -> event_id,id"
    selection_decisions ||--o{ invitations : "event_id,decision_id -> event_id,id"
    selection_decisions ||--o{ invitations : "application_id,decision_id -> application_id,id"
    events ||--o{ jam_deadline_changes : "event_id -> id"
    users ||--o{ jam_deadline_changes : "actor_id -> id"
    jam_settings ||--o{ jam_deadline_changes : "event_id,jam_id -> event_id,id"
    events ||--o{ jam_settings : "event_id -> id"
    events ||--o{ jury_assignments : "event_id -> id"
    users ||--o{ jury_assignments : "juror_id -> id"
    jury_selections ||--o{ jury_assignments : "event_id,selection_id -> event_id,id"
    jury_rubrics ||--o{ jury_assignments : "event_id,rubric_id -> event_id,id"
    events ||--o{ jury_criteria : "event_id -> id"
    jury_rubrics ||--o{ jury_criteria : "event_id,rubric_id -> event_id,id"
    events ||--o{ jury_reviews : "event_id -> id"
    jury_assignments ||--o{ jury_reviews : "event_id,assignment_id -> event_id,id"
    events ||--o{ jury_rubrics : "event_id -> id"
    award_categories ||--o{ jury_rubrics : "event_id,award_id -> event_id,id"
    events ||--o{ jury_scores : "event_id -> id"
    jury_reviews ||--o{ jury_scores : "event_id,review_id -> event_id,id"
    jury_criteria ||--o{ jury_scores : "event_id,criterion_id -> event_id,id"
    events ||--o{ jury_selections : "event_id -> id"
    users ||--o{ jury_selections : "selected_by -> id"
    games ||--o{ jury_selections : "event_id,game_id -> event_id,id"
    submissions ||--o{ jury_selections : "event_id,submission_id -> event_id,id"
    submissions ||--o{ jury_selections : "game_id,submission_id -> game_id,id"
    events ||--o{ media_albums : "event_id -> id"
    events ||--o{ media_assets : "event_id -> id"
    media_posts ||--o{ media_assets : "event_id,post_id -> event_id,id"
    files ||--o{ media_assets : "event_id,file_id -> event_id,id"
    events ||--o{ media_comments : "event_id -> id"
    users ||--o{ media_comments : "user_id -> id"
    media_posts ||--o{ media_comments : "event_id,post_id -> event_id,id"
    events ||--o{ media_likes : "event_id -> id"
    users ||--o{ media_likes : "user_id -> id"
    media_posts ||--o{ media_likes : "event_id,post_id -> event_id,id"
    events ||--o{ media_posts : "event_id -> id"
    users ||--o{ media_posts : "author_id -> id"
    media_albums |o--o{ media_posts : "event_id,album_id -> event_id,id"
    events ||--o{ media_reports : "event_id -> id"
    users ||--o{ media_reports : "reporter_id -> id"
    users |o--o{ media_reports : "moderator_id -> id"
    media_posts ||--o{ media_reports : "event_id,post_id -> event_id,id"
    media_comments |o--o{ media_reports : "event_id,comment_id -> event_id,id"
    media_comments |o--o{ media_reports : "post_id,comment_id -> post_id,id"
    events ||--o{ media_tags : "event_id -> id"
    users |o--o{ media_tags : "user_id -> id"
    media_posts ||--o{ media_tags : "event_id,post_id -> event_id,id"
    teams |o--o{ media_tags : "event_id,team_id -> event_id,id"
    events ||--o{ notifications : "event_id -> id"
    users ||--o{ notifications : "user_id -> id"
    announcements |o--o{ notifications : "event_id,announcement_id -> event_id,id"
    events ||--o{ organizer_tasks : "event_id -> id"
    users ||--o{ organizer_tasks : "assigned_to -> id"
    events ||--o{ outbox_messages : "event_id -> id"
    invitations |o--o{ outbox_messages : "event_id,invitation_id -> event_id,id"
    email_templates |o--o{ outbox_messages : "event_id,template_id -> event_id,id"
    events ||--o{ payouts : "event_id -> id"
    users |o--o{ payouts : "approved_by -> id"
    training_assignments ||--o{ payouts : "event_id,assignment_id -> event_id,id"
    training_rates ||--o{ payouts : "event_id,rate_id -> event_id,id"
    training_rates ||--o{ payouts : "assignment_id,rate_id -> assignment_id,id"
    events ||--o{ public_votes : "event_id -> id"
    users ||--o{ public_votes : "user_id -> id"
    award_categories ||--o{ public_votes : "event_id,award_id -> event_id,id"
    games ||--o{ public_votes : "event_id,game_id -> event_id,id"
    events ||--o{ reminder_rules : "event_id -> id"
    event_phases |o--o{ reminder_rules : "event_id,phase_id -> event_id,id"
    events ||--o{ retention_policies : "event_id -> id"
    events ||--o{ selection_criteria : "event_id -> id"
    selection_rule_versions ||--o{ selection_criteria : "event_id,rule_version_id -> event_id,id"
    events ||--o{ selection_decisions : "event_id -> id"
    users ||--o{ selection_decisions : "actor_id -> id"
    selection_rule_versions |o--o{ selection_decisions : "event_id,rule_version_id -> event_id,id"
    applications ||--o{ selection_decisions : "event_id,application_id -> event_id,id"
    events ||--o{ selection_rule_versions : "event_id -> id"
    users ||--o{ sessions : "user_id -> id"
    events ||--o{ sponsors : "event_id -> id"
    files |o--o{ sponsors : "event_id,logo_id -> event_id,id"
    events ||--o{ storage_quotas : "event_id -> id"
    events ||--o{ student_verifications : "event_id -> id"
    users ||--o{ student_verifications : "reviewer_id -> id"
    applications ||--o{ student_verifications : "event_id,application_id -> event_id,id"
    files |o--o{ student_verifications : "event_id,evidence_id -> event_id,id"
    events ||--o{ submission_assets : "event_id -> id"
    submissions ||--o{ submission_assets : "event_id,submission_id -> event_id,id"
    files ||--o{ submission_assets : "event_id,file_id -> event_id,id"
    events ||--o{ submission_members : "event_id -> id"
    users ||--o{ submission_members : "user_id -> id"
    submissions ||--o{ submission_members : "event_id,submission_id -> event_id,id"
    events ||--o{ submission_technologies : "event_id -> id"
    submissions ||--o{ submission_technologies : "event_id,submission_id -> event_id,id"
    events ||--o{ submissions : "event_id -> id"
    users ||--o{ submissions : "author_id -> id"
    games ||--o{ submissions : "event_id,game_id -> event_id,id"
    files |o--o{ submissions : "event_id,cover_id -> event_id,id"
    files |o--o{ submissions : "event_id,artifact_id -> event_id,id"
    events ||--o{ support_messages : "event_id -> id"
    users ||--o{ support_messages : "author_id -> id"
    support_requests ||--o{ support_messages : "event_id,request_id -> event_id,id"
    events ||--o{ support_requests : "event_id -> id"
    users ||--o{ support_requests : "requester_id -> id"
    users |o--o{ support_requests : "responder_id -> id"
    teams ||--o{ support_requests : "event_id,team_id -> event_id,id"
    users ||--o{ system_roles : "user_id -> id"
    events ||--o{ team_category_rules : "event_id -> id"
    team_rules ||--o{ team_category_rules : "event_id,team_rule_id -> event_id,id"
    event_categories ||--o{ team_category_rules : "event_id,category_id -> event_id,id"
    events ||--o{ team_changes : "event_id -> id"
    users ||--o{ team_changes : "user_id -> id"
    users ||--o{ team_changes : "actor_id -> id"
    teams ||--o{ team_changes : "event_id,team_id -> event_id,id"
    events ||--o{ team_generations : "event_id -> id"
    users ||--o{ team_generations : "actor_id -> id"
    team_rules ||--o{ team_generations : "event_id,team_rule_id -> event_id,id"
    events ||--o{ team_members : "event_id -> id"
    users ||--o{ team_members : "user_id -> id"
    teams ||--o{ team_members : "event_id,team_id -> event_id,id"
    event_categories ||--o{ team_members : "event_id,category_id -> event_id,id"
    events ||--o{ team_rules : "event_id -> id"
    event_rule_versions ||--o{ team_rules : "event_id,rule_version_id -> event_id,id"
    events ||--o{ team_tasks : "event_id -> id"
    users |o--o{ team_tasks : "assigned_to -> id"
    teams ||--o{ team_tasks : "event_id,team_id -> event_id,id"
    events ||--o{ teams : "event_id -> id"
    team_generations ||--o{ teams : "event_id,generation_id -> event_id,id"
    files |o--o{ teams : "event_id,logo_id -> event_id,id"
    events ||--o{ theme_versions : "event_id -> id"
    events ||--o{ training_answers : "event_id -> id"
    users ||--o{ training_answers : "author_id -> id"
    training_questions ||--o{ training_answers : "event_id,question_id -> event_id,id"
    events ||--o{ training_assignments : "event_id -> id"
    users ||--o{ training_assignments : "instructor_id -> id"
    training_sessions ||--o{ training_assignments : "event_id,session_id -> event_id,id"
    events ||--o{ training_feedback : "event_id -> id"
    users ||--o{ training_feedback : "author_id -> id"
    training_sessions ||--o{ training_feedback : "event_id,session_id -> event_id,id"
    events ||--o{ training_materials : "event_id -> id"
    users ||--o{ training_materials : "author_id -> id"
    training_sessions ||--o{ training_materials : "event_id,session_id -> event_id,id"
    files |o--o{ training_materials : "event_id,file_id -> event_id,id"
    events ||--o{ training_questions : "event_id -> id"
    users ||--o{ training_questions : "author_id -> id"
    training_sessions ||--o{ training_questions : "event_id,session_id -> event_id,id"
    events ||--o{ training_rates : "event_id -> id"
    training_assignments ||--o{ training_rates : "event_id,assignment_id -> event_id,id"
    events ||--o{ training_sessions : "event_id -> id"
    events ||--o{ workspace_allocations : "event_id -> id"
    workspaces ||--o{ workspace_allocations : "event_id,workspace_id -> event_id,id"
    teams ||--o{ workspace_allocations : "event_id,team_id -> event_id,id"
    events ||--o{ workspaces : "event_id -> id"
```
