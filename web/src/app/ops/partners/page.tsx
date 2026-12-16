'use client'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead } from '@/components/ops/kit'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

export default function PartnersPage() {
  const p = useApi<any>('/ops/partners')
  const d = p.data
  return (
    <>
      <PageHead title='Partner restaurants' sub='Mess Shield partners within 3 km. Ratings come from students after each delivered meal.' />
      {p.error ? (
        <ErrorBlock message={p.error.message} onRetry={p.reload} />
      ) : !d ? (
        <LoadingBlock rows={4} />
      ) : (
        <Card title={d.rule} sub={`Last ${d.window_days} days. Score is a Bayesian average: few ratings are pulled toward the overall mean (★ ${d.avg_rating.toFixed(2)}), so one bad night can't sink a partner.`}>
          <table className='w-full text-sm'>
            <thead>
              <tr className='text-muted-foreground border-b text-xs'>
                <th className='py-2 text-left font-semibold'>Restaurant</th>
                <th className='py-2 text-right font-semibold'>Ratings</th>
                <th className='py-2 text-right font-semibold'>Raw avg</th>
                <th className='py-2 text-right font-semibold'>Score</th>
                <th className='py-2 text-right font-semibold'>Distance</th>
                <th className='py-2 text-right font-semibold'>Action</th>
              </tr>
            </thead>
            <tbody>
              {d.partners.map((x: any) => (
                <tr key={x.id} className={cn('border-b last:border-0', x.replace && 'bg-destructive/5')}>
                  <td className='py-2.5 font-semibold'>{x.name}</td>
                  <td className='tabular py-2.5 text-right'>{x.ratings}</td>
                  <td className='tabular py-2.5 text-right'>{x.avg?.toFixed(2) ?? '—'}</td>
                  <td className='tabular py-2.5 text-right font-bold'>★ {x.score.toFixed(2)}</td>
                  <td className='tabular py-2.5 text-right'>{x.distance_km} km</td>
                  <td className='py-2.5 text-right text-xs font-bold'>
                    {x.replace ? <span className='text-destructive'>Replace this week</span> : <span className='text-muted-foreground'>Keep</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  )
}
