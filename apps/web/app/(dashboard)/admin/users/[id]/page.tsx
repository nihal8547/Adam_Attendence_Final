"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

export default function AdminUserRedirectPage() {
  const params = useParams();
  const router = useRouter();

  useEffect(() => {
    if (params?.id) {
      router.replace(`/admin/attendance/${params.id}`);
    }
  }, [params, router]);

  return (
    <div className="flex items-center justify-center min-h-[300px]">
      <div className="animate-spin rounded-full h-6 w-6 border-2 border-slate-900 border-t-transparent" />
    </div>
  );
}
