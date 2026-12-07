/*
 * The demo classroom (#787): `/classroom/demo`, a classroom with no teacher
 * and no backend, which the guided tour opens to show what the virtual
 * classroom is like. It asks the backend for nothing: no seat, no request, no
 * allowance. Leaving goes back to the page the visitor came from, when the
 * link that opened it said so in `state.from`, else to their home (a
 * student's is the map). Murmi's guide (`ClassroomGuide`) carries on here
 * when it brought the student in.
 */
import { useLocation } from 'react-router-dom'
import { DEMO_CLASSROOM_PATH } from '@/app/router/routeManifest'
import { DemoClassroom } from '@/features/classroom/demo/DemoClassroom'
import { ClassroomGuide } from '@/features/guide/ClassroomGuide'
import { getReturnPath, pathFromState } from '@/lib/authRoutes'
import { useAuthStore } from '@/store/authStore'
import type { UserRole } from '@/types/user'

/** Where leaving the demo goes: the page in `state.from` if the role may open it, else the role's home. */
export function demoClassroomBackTo(state: unknown, role: UserRole = 'student'): string {
  const back = getReturnPath({ role }, pathFromState(state))
  return back.split(/[?#]/)[0].toLowerCase() === DEMO_CLASSROOM_PATH ? getReturnPath({ role }, undefined) : back
}

export function DemoClassroomPage() {
  const location = useLocation()
  const role = useAuthStore((state) => state.user?.role) ?? 'student'
  // The same account key the star map reads the guide under.
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const backTo = demoClassroomBackTo(location.state, role)
  return (
    <>
      <DemoClassroom backTo={backTo} />
      {role === 'student' && <ClassroomGuide ownerId={ownerId} backTo={backTo} />}
    </>
  )
}
