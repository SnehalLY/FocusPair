"use client";
import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

export function useCircleChannel(circleId:string|undefined,tables:string[],refresh:()=>void){useEffect(()=>{if(!circleId)return;const supabase=createClient();const channel=supabase.channel(`circle-data-${circleId}-${tables.join("-")}`);tables.forEach(table=>channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`circle_id=eq.${circleId}`},refresh));channel.subscribe();return()=>{void supabase.removeChannel(channel)}},[circleId,refresh,tables])}
