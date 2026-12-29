import { Link, useLocation, useParams } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Columns, PageHeader, Proposal, ProposalAction, RehabLinks, Section, Pending } from '@/components/work/WorkUi'
import { getUnit } from '@/data/mock'
import { canCreateTask, canViewUnit } from '@/lib/access'
import { formatDateHe } from '@/lib/utils'
import { isPlanned, stageLink, subjectLabel, useVisits, visitPeople, visitStatusLabel } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'

export function VisitDetail() {
  const { unitId, visitId } = useParams()
  const saved = Boolean((useLocation().state as { saved?: boolean } | null)?.saved)
  const { currentUser } = useApp()
  const unit = unitId ? getUnit(unitId) : undefined
  const allowed = Boolean(unitId && canViewUnit(currentUser, unitId))
  const { visits, ready, error } = useVisits(allowed && unitId ? [unitId] : [], currentUser.id)

  if (!unit || !allowed) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">הביקור לא נמצא או שאינו משויך אליך.</p>
        <Link to="/visits" className="mt-3 inline-flex text-signal-blue hover:underline">חזרה לביקורים</Link>
      </Panel>
    )
  }
  if (!ready) return <p className="text-slate-gray">טוען ביקור…</p>
  if (error) return <p className="text-danger" role="alert">{error}</p>
  const visit = visits.find((item) => item.id === visitId)
  if (!visit) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">הביקור לא נמצא.</p>
        <Link to="/visits" className="mt-3 inline-flex text-signal-blue hover:underline">חזרה לביקורים</Link>
      </Panel>
    )
  }

  const people = visitPeople(visit)
  const planned = isPlanned(visit)
  const rehab = stageLink(visit.rehabPrimaryStageId)
  const isMatam = canCreateTask(currentUser)
  const when = `${formatDateHe(visit.date)}${visit.timeHe ? ` בשעה ${visit.timeHe}` : ''}`

  return (
    <div className="page-stack">
      <PageHeader
        crumbs={[{ label: isMatam ? 'יחידות טיפול' : 'משפחות', to: '/units' }, { label: `משפחת ${unit.familyName}`, to: `/units/${unit.id}` }, { label: 'ביקורים', to: `/units/${unit.id}?tab=visits` }, { label: formatDateHe(visit.date) }]}
        title={`${visit.visitTypeHe ?? 'ביקור'} · ${subjectLabel(unit.id, visit.memberId)}`}
        badges={<Badge tone={planned ? 'accent' : 'success'} className="text-[12px]">{visitStatusLabel[visit.status ?? 'completed']}</Badge>}
        lede={[when, visit.modeHe, `ביצוע: ${visit.visitedBy}`].filter(Boolean).join(' · ')}
      />
      {currentUser.role === 'molecule' && <Pending>היקף המידע לנציג: תוכן הביקור, המשתתפים והקשר לשיקום.</Pending>}
      {saved && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success-bg px-4 py-3 text-[14px] text-success">
          <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" aria-hidden />הביקור נשמר בתיק</span>
          <span className="flex gap-4 font-semibold underline">
            {rehab ? <Link to={rehab.href}>חזרה לשלב השיקום</Link> : visit.memberId && <Link to={`/units/${unit.id}/people/${visit.memberId}`}>לתיק האישי</Link>}
            <Link to="/">לרשימת העבודה</Link>
          </span>
        </div>
      )}
      <Columns
        main={
          <>
            <Section title={planned ? 'מטרת הביקור' : 'סיכום'} padded>
              <p className="whitespace-pre-line text-[15px] leading-relaxed">{visit.summary}</p>
              {isMatam && !planned && (
                <div className="mt-4 border-t border-hairline pt-3">
                  <Button asChild variant="outline" size="sm">
                    <Link to={`/tasks/new?unitId=${unit.id}${visit.memberId ? `&memberId=${visit.memberId}` : ''}${rehab ? `&rehabStageId=${rehab.stage.id}&affiliation=rehab` : ''}`}>פתיחת משימת המשך</Link>
                  </Button>
                </div>
              )}
            </Section>
            {rehab && (
              <Section title="קשר לשיקום" padded>
                <RehabLinks primary={visit.rehabPrimaryStageId} secondary={visit.rehabSecondaryStageIds} />
              </Section>
            )}
            {isMatam && (
              <Proposal title={planned ? 'ניהול ביקור מתוכנן' : 'ניהול הביקור'} note={planned ? 'תיעוד ישירות מתוך הביקור המתוכנן, או ביטולו.' : 'תיקון הסיכום או ביטול הביקור אחרי השמירה.'}>
                {visit.followUpHe && (
                  <p className="mb-3 rounded-lg bg-paper px-3 py-2 text-[14px]"><span className="font-semibold">פעולות המשך: </span>{visit.followUpHe}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <ProposalAction>{planned ? 'תיעוד הביקור' : 'עריכת סיכום'}</ProposalAction>
                  <ProposalAction>ביטול ביקור</ProposalAction>
                </div>
              </Proposal>
            )}
          </>
        }
        side={
          <Section title="משתתפים">
            {people.map((person) => (
              <Link key={person.id} to={`/units/${unit.id}/people/${person.id}`} className="block px-4 py-3 hover:bg-soft-cyan sm:px-5">
                <span className="block text-[14px] font-semibold text-signal-blue">{person.name}</span>
                <span className="text-[13px] text-slate-gray">{person.relation}{person.id === visit.memberId && people.length > 1 ? ' · במרכז הביקור' : ''}</span>
              </Link>
            ))}
            <Link to={`/units/${unit.id}`} className="block px-4 py-3 text-[14px] text-signal-blue hover:bg-soft-cyan sm:px-5">לתיק משפחת {unit.familyName}</Link>
          </Section>
        }
      />
    </div>
  )
}
