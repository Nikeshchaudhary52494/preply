
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "admin_audit_log": {
                  Row: {
                    "action": string,"admin_id": string | null,"created_at": string,"details": Json | null,"id": string,"target_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_id"?: string | null,"created_at"?: string,"details"?: Json | null,"id"?: string,"target_user_id"?: string | null
                  }
                  Update: {
                    "action"?: string,"admin_id"?: string | null,"created_at"?: string,"details"?: Json | null,"id"?: string,"target_user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"challenge_questions": {
                  Row: {
                    "challenge_id": string,"position": number,"question_bank_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_id": string,"position": number,"question_bank_id": string
                  }
                  Update: {
                    "challenge_id"?: string,"position"?: number,"question_bank_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "challenge_questions_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "challenge_questions_question_bank_id_fkey"
      columns: ["question_bank_id"]
isOneToOne: false
      referencedRelation: "question_bank"
      referencedColumns: ["id"]
    }
                  ]
                },"challenges": {
                  Row: {
                    "created_at": string,"created_by": string | null,"difficulty": string,"duration_seconds": number,"exam_name": string,"id": string,"is_published": boolean,"question_count": number,"target_user_id": string | null,"title": string,"topic": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"difficulty": string,"duration_seconds": number,"exam_name": string,"id"?: string,"is_published"?: boolean,"question_count": number,"target_user_id"?: string | null,"title": string,"topic": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"difficulty"?: string,"duration_seconds"?: number,"exam_name"?: string,"id"?: string,"is_published"?: boolean,"question_count"?: number,"target_user_id"?: string | null,"title"?: string,"topic"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_balances": {
                  Row: {
                    "balance": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "balance"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_settings": {
                  Row: {
                    "cost_per_question": number,"id": boolean,"max_jobs_per_hour": number,"starting_credits": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_per_question"?: number,"id"?: boolean,"max_jobs_per_hour"?: number,"starting_credits"?: number,"updated_at"?: string
                  }
                  Update: {
                    "cost_per_question"?: number,"id"?: boolean,"max_jobs_per_hour"?: number,"starting_credits"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_transactions": {
                  Row: {
                    "amount": number,"created_at": string,"description": string | null,"event_type": string,"generation_job_id": string | null,"id": string,"idempotency_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"description"?: string | null,"event_type": string,"generation_job_id"?: string | null,"id"?: string,"idempotency_key": string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"description"?: string | null,"event_type"?: string,"generation_job_id"?: string | null,"id"?: string,"idempotency_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_transactions_generation_job_id_fkey"
      columns: ["generation_job_id"]
isOneToOne: false
      referencedRelation: "generation_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"exams": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"generation_jobs": {
                  Row: {
                    "accepted_count": number,"completed_at": string | null,"created_at": string,"credits_reserved": number,"error_code": string | null,"id": string,"idempotency_key": string,"input": NonNullable<Json>,"model": string | null,"provider": string | null,"rejected_count": number,"requested_count": number,"started_at": string | null,"status": string,"test_session_id": string | null,"usage": Json | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_count"?: number,"completed_at"?: string | null,"created_at"?: string,"credits_reserved"?: number,"error_code"?: string | null,"id"?: string,"idempotency_key": string,"input": NonNullable<Json>,"model"?: string | null,"provider"?: string | null,"rejected_count"?: number,"requested_count": number,"started_at"?: string | null,"status"?: string,"test_session_id"?: string | null,"usage"?: Json | null,"user_id": string
                  }
                  Update: {
                    "accepted_count"?: number,"completed_at"?: string | null,"created_at"?: string,"credits_reserved"?: number,"error_code"?: string | null,"id"?: string,"idempotency_key"?: string,"input"?: NonNullable<Json>,"model"?: string | null,"provider"?: string | null,"rejected_count"?: number,"requested_count"?: number,"started_at"?: string | null,"status"?: string,"test_session_id"?: string | null,"usage"?: Json | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "generation_jobs_test_session_id_fkey"
      columns: ["test_session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"created_at": string,"display_name": string | null,"email": string | null,"id": string,"role": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"email"?: string | null,"id": string,"role"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_url"?: string | null,"created_at"?: string,"display_name"?: string | null,"email"?: string | null,"id"?: string,"role"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"question_attempts": {
                  Row: {
                    "answered_at": string | null,"attempt_type": string,"created_at": string,"id": string,"is_correct": boolean | null,"marked_for_review": boolean,"selected_option": string | null,"test_session_id": string,"test_session_question_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answered_at"?: string | null,"attempt_type": string,"created_at"?: string,"id"?: string,"is_correct"?: boolean | null,"marked_for_review"?: boolean,"selected_option"?: string | null,"test_session_id": string,"test_session_question_id": string,"user_id": string
                  }
                  Update: {
                    "answered_at"?: string | null,"attempt_type"?: string,"created_at"?: string,"id"?: string,"is_correct"?: boolean | null,"marked_for_review"?: boolean,"selected_option"?: string | null,"test_session_id"?: string,"test_session_question_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_attempts_test_session_id_fkey"
      columns: ["test_session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "question_attempts_test_session_question_id_fkey"
      columns: ["test_session_question_id"]
isOneToOne: true
      referencedRelation: "test_session_questions"
      referencedColumns: ["id"]
    }
                  ]
                },"question_bank": {
                  Row: {
                    "correct_option": string,"created_at": string,"created_by": string | null,"difficulty": string,"exam_name": string,"explanation": string,"id": string,"language": string,"normalized_fingerprint": string,"options": NonNullable<Json>,"question_text": string,"question_type": string,"source_file_id": string | null,"source_ref": string | null,"source_type": string,"topic": string,"topic_tag": string | null,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_option": string,"created_at"?: string,"created_by"?: string | null,"difficulty": string,"exam_name": string,"explanation": string,"id"?: string,"language"?: string,"normalized_fingerprint": string,"options": NonNullable<Json>,"question_text": string,"question_type"?: string,"source_file_id"?: string | null,"source_ref"?: string | null,"source_type": string,"topic": string,"topic_tag"?: string | null,"visibility"?: string
                  }
                  Update: {
                    "correct_option"?: string,"created_at"?: string,"created_by"?: string | null,"difficulty"?: string,"exam_name"?: string,"explanation"?: string,"id"?: string,"language"?: string,"normalized_fingerprint"?: string,"options"?: NonNullable<Json>,"question_text"?: string,"question_type"?: string,"source_file_id"?: string | null,"source_ref"?: string | null,"source_type"?: string,"topic"?: string,"topic_tag"?: string | null,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_bank_source_file_id_fkey"
      columns: ["source_file_id"]
isOneToOne: false
      referencedRelation: "reference_files"
      referencedColumns: ["id"]
    }
                  ]
                },"reference_files": {
                  Row: {
                    "created_at": string,"extracted_text": string | null,"file_size_bytes": number,"id": string,"mime_type": string,"original_filename": string,"page_count": number | null,"processing_error": string | null,"processing_status": string,"storage_path": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"extracted_text"?: string | null,"file_size_bytes": number,"id"?: string,"mime_type": string,"original_filename": string,"page_count"?: number | null,"processing_error"?: string | null,"processing_status"?: string,"storage_path": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"extracted_text"?: string | null,"file_size_bytes"?: number,"id"?: string,"mime_type"?: string,"original_filename"?: string,"page_count"?: number | null,"processing_error"?: string | null,"processing_status"?: string,"storage_path"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"revision_queue": {
                  Row: {
                    "created_at": string,"id": string,"last_attempt_at": string | null,"question_bank_id": string,"source_test_session_question_id": string,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_attempt_at"?: string | null,"question_bank_id": string,"source_test_session_question_id": string,"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_attempt_at"?: string | null,"question_bank_id"?: string,"source_test_session_question_id"?: string,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "revision_queue_question_bank_id_fkey"
      columns: ["question_bank_id"]
isOneToOne: false
      referencedRelation: "question_bank"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "revision_queue_source_test_session_question_id_fkey"
      columns: ["source_test_session_question_id"]
isOneToOne: false
      referencedRelation: "test_session_questions"
      referencedColumns: ["id"]
    }
                  ]
                },"test_session_answer_keys": {
                  Row: {
                    "correct_option": string,"explanation": string,"test_session_id": string,"test_session_question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "correct_option": string,"explanation": string,"test_session_id": string,"test_session_question_id": string
                  }
                  Update: {
                    "correct_option"?: string,"explanation"?: string,"test_session_id"?: string,"test_session_question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_session_answer_keys_test_session_id_fkey"
      columns: ["test_session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "test_session_answer_keys_test_session_question_id_fkey"
      columns: ["test_session_question_id"]
isOneToOne: true
      referencedRelation: "test_session_questions"
      referencedColumns: ["id"]
    }
                  ]
                },"test_session_questions": {
                  Row: {
                    "id": string,"position": number,"question_bank_id": string | null,"question_snapshot": NonNullable<Json>,"test_session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"position": number,"question_bank_id"?: string | null,"question_snapshot": NonNullable<Json>,"test_session_id": string
                  }
                  Update: {
                    "id"?: string,"position"?: number,"question_bank_id"?: string | null,"question_snapshot"?: NonNullable<Json>,"test_session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_session_questions_question_bank_id_fkey"
      columns: ["question_bank_id"]
isOneToOne: false
      referencedRelation: "question_bank"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "test_session_questions_test_session_id_fkey"
      columns: ["test_session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"test_sessions": {
                  Row: {
                    "accuracy": number | null,"challenge_id": string | null,"correct_count": number | null,"created_at": string,"difficulty": string,"duration_seconds": number,"exam_name": string,"id": string,"idempotency_key": string | null,"incorrect_count": number | null,"max_score": number | null,"question_count": number,"score": number | null,"scoring": NonNullable<Json>,"source_test_session_id": string | null,"started_at": string | null,"status": string,"submitted_at": string | null,"test_type": string,"time_taken_seconds": number | null,"topic": string,"unanswered_count": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy"?: number | null,"challenge_id"?: string | null,"correct_count"?: number | null,"created_at"?: string,"difficulty": string,"duration_seconds": number,"exam_name": string,"id"?: string,"idempotency_key"?: string | null,"incorrect_count"?: number | null,"max_score"?: number | null,"question_count": number,"score"?: number | null,"scoring"?: NonNullable<Json>,"source_test_session_id"?: string | null,"started_at"?: string | null,"status"?: string,"submitted_at"?: string | null,"test_type": string,"time_taken_seconds"?: number | null,"topic": string,"unanswered_count"?: number | null,"user_id": string
                  }
                  Update: {
                    "accuracy"?: number | null,"challenge_id"?: string | null,"correct_count"?: number | null,"created_at"?: string,"difficulty"?: string,"duration_seconds"?: number,"exam_name"?: string,"id"?: string,"idempotency_key"?: string | null,"incorrect_count"?: number | null,"max_score"?: number | null,"question_count"?: number,"score"?: number | null,"scoring"?: NonNullable<Json>,"source_test_session_id"?: string | null,"started_at"?: string | null,"status"?: string,"submitted_at"?: string | null,"test_type"?: string,"time_taken_seconds"?: number | null,"topic"?: string,"unanswered_count"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "test_sessions_challenge_id_fkey"
      columns: ["challenge_id"]
isOneToOne: false
      referencedRelation: "challenges"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "test_sessions_source_test_session_id_fkey"
      columns: ["source_test_session_id"]
isOneToOne: false
      referencedRelation: "test_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"topics": {
                  Row: {
                    "created_at": string,"exam_id": string | null,"id": string,"name": string,"parent_topic_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exam_id"?: string | null,"id"?: string,"name": string,"parent_topic_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"exam_id"?: string | null,"id"?: string,"name"?: string,"parent_topic_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "topics_exam_id_fkey"
      columns: ["exam_id"]
isOneToOne: false
      referencedRelation: "exams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "topics_parent_topic_id_fkey"
      columns: ["parent_topic_id"]
isOneToOne: false
      referencedRelation: "topics"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "activity_days":
{ Args: Record<PropertyKey, never>; Returns: {
              "day": string,"tests": number
            }[]
                           },
"admin_adjust_credits":
{ Args: { "p_amount": number,"p_idempotency_key": string,"p_reason": string,"p_user_id": string }; Returns: number
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "accuracy": number,"active_7d": number,"admins": number,"challenge_attempts": number,"challenges": number,"questions_answered": number,"tests_completed": number,"users": number
            }[]
                           },
"admin_user_stats":
{ Args: { "p_limit"?: number,"p_search"?: string }; Returns: {
              "accuracy": number,"credits": number,"display_name": string,"email": string,"id": string,"joined_at": string,"last_active": string,"role": string,"tests_completed": number,"total_score": number
            }[]
                           },
"analytics_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "accuracy": number,"correct": number,"incorrect": number,"questions_answered": number,"questions_presented": number,"tests_completed": number,"tests_today": number
            }[]
                           },
"analytics_series":
{ Args: { "p_bucket"?: string,"p_days": number }; Returns: {
              "avg_accuracy": number,"bucket": string,"correct": number,"incorrect": number,"tests": number,"unanswered": number
            }[]
                           },
"analytics_tests":
{ Args: { "p_days": number }; Returns: {
              "accuracy": number,"id": string,"max_score": number,"score": number,"submitted_at": string,"topic": string
            }[]
                           },
"analytics_topics":
{ Args: { "p_days": number }; Returns: {
              "accuracy": number,"correct": number,"incorrect": number,"tests": number,"topic": string
            }[]
                           },
"challenge_leaderboard":
{ Args: { "p_challenge_id": string }; Returns: {
              "accuracy": number,"is_me": boolean,"max_score": number,"name": string,"rank": number,"score": number,"submitted_at": string,"time_taken_seconds": number
            }[]
                           },
"create_challenge":
{ Args: { "p_admin_id": string,"p_difficulty": string,"p_duration_seconds": number,"p_exam_name": string,"p_questions": Json,"p_target_user_id": string,"p_title": string,"p_topic": string }; Returns: string
                           },
"create_test_session":
{ Args: { "p_difficulty": string,"p_duration_seconds": number,"p_exam_name": string,"p_idempotency_key": string,"p_questions": Json,"p_source_file_id"?: string,"p_test_type": string,"p_topic": string,"p_user_id": string }; Returns: string
                           },
"exam_topic_leaderboard":
{ Args: { "p_exam": string,"p_topic"?: string }; Returns: {
              "challenges": number,"is_me": boolean,"name": string,"rank": number,"total_max": number,"total_score": number,"total_time_seconds": number
            }[]
                           },
"fail_stale_generation_jobs":
{ Args: { "p_older_than"?: string,"p_user_id": string }; Returns: number
                           },
"finalize_expired_tests":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"finish_generation_job":
{ Args: { "p_accepted"?: number,"p_error_code"?: string,"p_job_id": string,"p_rejected"?: number,"p_status": string,"p_test_session_id"?: string,"p_usage"?: Json,"p_used_credits"?: number }; Returns: undefined
                           },
"local_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"mcq_options_valid":
{ Args: { "o": Json }; Returns: boolean
                           },
"my_timezone":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"retake_test":
{ Args: { "p_idempotency_key": string,"p_session_id": string }; Returns: string
                           },
"revision_eligible":
{ Args: { "p_exam"?: string,"p_topic"?: string }; Returns: {
              "exam_name": string,"last_attempt_at": string,"question_bank_id": string,"question_text": string,"queue_id": string,"source_test_session_question_id": string,"topic": string
            }[]
                           },
"save_answers":
{ Args: { "p_answers": Json,"p_session_id": string }; Returns: undefined
                           },
"set_revision_status":
{ Args: { "p_add": boolean,"p_test_session_question_id": string }; Returns: undefined
                           },
"start_challenge":
{ Args: { "p_challenge_id": string }; Returns: string
                           },
"start_generation_job":
{ Args: { "p_idempotency_key": string,"p_input": Json,"p_model": string,"p_provider": string,"p_requested_count": number,"p_user_id": string }; Returns: {
              "created": boolean,"job_id": string
            }[]
                           },
"start_revision":
{ Args: { "p_exam"?: string,"p_idempotency_key": string,"p_limit"?: number,"p_topic"?: string }; Returns: string
                           },
"start_test":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"submit_test":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"test_history":
{ Args: { "p_from"?: string,"p_limit"?: number,"p_offset"?: number,"p_result"?: string,"p_search"?: string,"p_to"?: string,"p_type"?: string }; Returns: {
              "accuracy": number,"created_at": string,"difficulty": string,"duration_seconds": number,"exam_name": string,"id": string,"max_score": number,"question_count": number,"score": number,"status": string,"submitted_at": string,"test_type": string,"time_taken_seconds": number,"topic": string,"total_count": number
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
