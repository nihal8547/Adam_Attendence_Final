"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function DemoRedirectPage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/admin/jobs");
  }, [router]);
  return null;
}
