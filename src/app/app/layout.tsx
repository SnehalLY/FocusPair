import { redirect } from "next/navigation";
import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { SetupRequired } from "@/components/setup-required";
import { AppShell } from "@/components/app-shell";
import type { Circle } from "@/lib/types";

export default async function ProtectedLayout({children}:{children:React.ReactNode}){if(!hasSupabaseEnv())return <SetupRequired/>;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login");const [{data:profile},{data:memberships}]=await Promise.all([supabase.from("profiles").select("display_name").eq("id",user.id).maybeSingle(),supabase.from("circle_members").select("role,circles(id,name,invite_code)").eq("user_id",user.id)]);const circles=(memberships??[]).flatMap(row=>{const c=Array.isArray(row.circles)?row.circles[0]:row.circles;return c?[{...c,role:row.role} as Circle]:[]});return <AppShell circles={circles} displayName={profile?.display_name??user.email?.split("@")[0]??"friend"}>{children}</AppShell>}
