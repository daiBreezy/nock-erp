import { Suspense } from "react"
import { SignupForm } from "@/components/auth/signup-form"

export default function Page() {
  return <Suspense><SignupForm /></Suspense>
}
