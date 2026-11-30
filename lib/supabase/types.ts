/**
 * Database types for the Supabase client. Hand-maintained to match supabase/migrations.
 * When the Supabase CLI is linked, regenerate with:
 *   npx supabase gen types typescript --linked > lib/supabase/types.ts
 */

import type { BotRank, DepartmentKind } from "@/lib/team/constants";

export type OfficeOpenAt = "ground" | "last";
export type BotStatus = "idle" | "working" | "waiting_on_me" | "error" | "scheduled";

export type WorkspaceRow = {
  id: string;
  owner_id: string;
  name: string;
  slug: string;
  icon: string;
  timezone: string;
  last_seen_at: string | null;
  office_open_at: OfficeOpenAt;
  last_floor_id: string | null;
  created_at: string;
  updated_at: string;
}

export type DepartmentRow = {
  id: string;
  workspace_id: string;
  kind: DepartmentKind;
  name: string;
  tint: string;
  icon: string;
  description: string;
  position: number;
  created_at: string;
  updated_at: string;
}

export type BotRow = {
  id: string;
  workspace_id: string;
  department_id: string;
  name: string;
  role_title: string;
  rank: BotRank;
  avatar: string;
  colour: string;
  instructions: string;
  app_keys: string[];
  model: string | null;
  schedule: string | null;
  status: BotStatus;
  created_at: string;
  updated_at: string;
}

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      workspaces: Table<WorkspaceRow, "owner_id" | "name" | "slug" | "icon">;
      departments: Table<DepartmentRow, "workspace_id" | "name" | "tint" | "position">;
      bots: Table<
        BotRow,
        "workspace_id" | "department_id" | "name" | "role_title" | "rank" | "avatar" | "colour"
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      create_workspace: {
        Args: { p_name: string; p_icon: string; p_team: unknown };
        Returns: WorkspaceRow;
      };
      create_department: {
        Args: {
          p_workspace_id: string;
          p_name: string;
          p_tint: string;
          p_icon: string;
          p_description: string;
        };
        Returns: DepartmentRow;
      };
      reorder_departments: {
        Args: { p_workspace_id: string; p_ids: string[] };
        Returns: undefined;
      };
      delete_department: {
        Args: {
          p_department_id: string;
          p_bots_action: string | null;
          p_target_department_id: string | null;
        };
        Returns: undefined;
      };
      save_bot: {
        Args: { p: unknown };
        Returns: BotRow;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
}
