"use client";
import { PageError } from "@/components/page-state";
export default function ErrorPage({error,reset}:{error:Error;reset:()=>void}){return <PageError message={error.message||"The page could not be loaded."} retry={reset}/>}
