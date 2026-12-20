"use client";
import { createContext,useContext,useEffect,useMemo,useState } from "react";
import type { Circle } from "@/lib/types";

type CircleState={circles:Circle[];circle:Circle|null;setCircleId:(id:string)=>void};
const Context=createContext<CircleState>({circles:[],circle:null,setCircleId:()=>undefined});
export function CircleProvider({circles,children}:{circles:Circle[];children:React.ReactNode}){const [id,setId]=useState(circles[0]?.id??"");useEffect(()=>{const saved=localStorage.getItem("focuspair-circle");if(saved&&circles.some(c=>c.id===saved))setId(saved)},[circles]);function setCircleId(next:string){setId(next);localStorage.setItem("focuspair-circle",next)}const value=useMemo(()=>({circles,circle:circles.find(c=>c.id===id)??circles[0]??null,setCircleId}),[circles,id]);return <Context.Provider value={value}>{children}</Context.Provider>}
export const useCircle=()=>useContext(Context);
