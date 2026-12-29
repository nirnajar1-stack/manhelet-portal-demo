import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '@/components/shell/AppShell'
import { FamiliesShell } from '@/components/families/FamiliesShell'
import { FamiliesCompanion } from '@/pages/families/FamiliesCompanion'
import { FamiliesHome } from '@/pages/families/FamiliesHome'
import { FamiliesPrograms } from '@/pages/families/FamiliesPrograms'
import { FamiliesRequests } from '@/pages/families/FamiliesRequests'
import { CaseloadVisits } from '@/pages/CaseloadVisits'
import { FollowUp } from '@/pages/FollowUp'
import { Knowledge } from '@/pages/Knowledge'
import { MatamHome } from '@/pages/MatamHome'
import { MoleculeHome } from '@/pages/MoleculeHome'
import { NewTask } from '@/pages/NewTask'
import { PersonFile } from '@/pages/PersonFile'
import { SearchResults } from '@/pages/SearchResults'
import { OrgHome } from '@/pages/OrgHome'
import { Programs } from '@/pages/Programs'
import { TaskCenter } from '@/pages/TaskCenter'
import { TaskDetail } from '@/pages/TaskDetail'
import { UnitCase } from '@/pages/UnitCase'
import { VisitCreate } from '@/pages/VisitCreate'
import { VisitDetail } from '@/pages/VisitDetail'
import { UnitsList } from '@/pages/UnitsList'
import { RehabGoalBank } from '@/pages/RehabGoalBank'
import { RehabGoalDetail } from '@/pages/RehabGoalDetail'
import { RehabDemoLayout } from '@/pages/rehab-demo/RehabDemoLayout'
import { RehabErd } from '@/pages/rehab-demo/RehabErd'
import { RehabHouseholds } from '@/pages/rehab-demo/RehabHouseholds'
import { RehabOverview } from '@/pages/rehab-demo/RehabOverview'
import { RehabPermissions } from '@/pages/rehab-demo/RehabPermissions'
import { RehabProgramDetail } from '@/pages/rehab-demo/RehabProgramDetail'
import { RehabPrograms } from '@/pages/rehab-demo/RehabPrograms'
import { RehabScenarios } from '@/pages/rehab-demo/RehabScenarios'
import { StageshowPage } from '@/stageshow/StageshowPage'
import { canCreateTask } from '@/lib/access'
import { routerBasename } from '@/lib/base-path'
import { AppProvider, useApp } from '@/state/AppContext'

function RoleHome() {
  const { currentUser } = useApp()
  if (currentUser.role === 'molecule') return <Navigate to="/molecule" replace />
  if (currentUser.role === 'family') return <Navigate to="/families" replace />
  return <MatamHome />
}

function homeForRole(role: string) {
  if (role === 'molecule') return '/molecule'
  if (role === 'family') return '/families'
  return '/'
}

/** Direct `/tasks/new` (including refresh) is Matam-only. */
function NewTaskRoute() {
  const { currentUser } = useApp()
  if (!canCreateTask(currentUser)) {
    return <Navigate to={homeForRole(currentUser.role)} replace />
  }
  return <NewTask />
}

/** Stageshow sits outside AppShell; family users still return to the families portal. */
function StageshowRoute() {
  const { currentUser } = useApp()
  if (currentUser.role === 'family') {
    return <Navigate to="/families" replace />
  }
  return <StageshowPage />
}

function Bootstrap() {
  const { refreshTasks } = useApp()
  useEffect(() => {
    void refreshTasks()
  }, [refreshTasks])
  return (
    <Routes>
      <Route path="stageshow" element={<StageshowRoute />} />
      <Route element={<AppShell />}>
        <Route index element={<RoleHome />} />
        <Route path="tasks" element={<TaskCenter />} />
        <Route path="tasks/new" element={<NewTaskRoute />} />
        <Route path="tasks/:taskId" element={<TaskDetail />} />
        <Route path="units" element={<UnitsList />} />
        <Route path="units/:unitId" element={<UnitCase />} />
        <Route path="units/:unitId/people/:memberId" element={<PersonFile />} />
        <Route path="units/:unitId/visits/:visitId" element={<VisitDetail />} />
        <Route path="search" element={<SearchResults />} />
        <Route path="follow-up" element={<FollowUp />} />
        <Route path="visits" element={<CaseloadVisits />} />
        <Route path="visits/new" element={<VisitCreate />} />
        <Route path="knowledge" element={<Knowledge />} />
        <Route path="programs" element={<Programs />} />
        <Route path="org" element={<OrgHome />} />
        <Route path="molecule" element={<MoleculeHome />} />
        <Route path="families" element={<FamiliesShell />}>
          <Route index element={<FamiliesHome />} />
          <Route path="requests" element={<FamiliesRequests />} />
          <Route path="companion" element={<FamiliesCompanion />} />
          <Route path="programs" element={<FamiliesPrograms />} />
        </Route>
        <Route path="family" element={<Navigate to="/families" replace />} />
        <Route path="rehab/bank" element={<RehabGoalBank />} />
        <Route path="rehab/goals/:goalId" element={<RehabGoalDetail />} />
        <Route path="rehab-demo" element={<RehabDemoLayout />}>
          <Route index element={<RehabOverview />} />
          <Route path="erd" element={<RehabErd />} />
          <Route path="households" element={<RehabHouseholds />} />
          <Route path="programs" element={<RehabPrograms />} />
          <Route path="programs/:programId" element={<RehabProgramDetail />} />
          <Route path="scenarios" element={<RehabScenarios />} />
          <Route path="permissions" element={<RehabPermissions />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={routerBasename()}>
      <AppProvider>
        <Bootstrap />
      </AppProvider>
    </BrowserRouter>
  )
}
