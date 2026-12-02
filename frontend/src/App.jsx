import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/layout/AppLayout.jsx'

// 手机端按页面加载代码，首次打开只下载当前页面。
const Dashboard = lazy(() => import('./pages/Dashboard.jsx').then((module) => ({ default: module.Dashboard })))
const Projects = lazy(() => import('./pages/Projects.jsx').then((module) => ({ default: module.Projects })))
const ProjectDetail = lazy(() => import('./pages/ProjectDetail.jsx').then((module) => ({ default: module.ProjectDetail })))
const CreateProject = lazy(() => import('./pages/CreateProject.jsx').then((module) => ({ default: module.CreateProject })))
const DisputeDetail = lazy(() => import('./pages/DisputeDetail.jsx').then((module) => ({ default: module.DisputeDetail })))
const Activity = lazy(() => import('./pages/Activity.jsx').then((module) => ({ default: module.Activity })))

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="projects" element={<Projects />} />
        <Route path="projects/:projectId" element={<ProjectDetail />} />
        <Route path="projects/:projectId/milestones/:milestoneIndex/dispute" element={<DisputeDetail />} />
        <Route path="create" element={<CreateProject />} />
        <Route path="activity" element={<Activity />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
