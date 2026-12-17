'use client'

import { useState } from 'react'

import { CheckCircle2, MapPin, PlugZap, XCircle } from 'lucide-react'
import { toast } from 'sonner'

import { ErrorBlock, LoadingBlock } from '@/components/app/states'
import { Card, PageHead } from '@/components/ops/kit'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api, invalidate } from '@/lib/api'
import { dayTime } from '@/lib/format'
import { useApi } from '@/lib/use-api'
import { cn } from '@/lib/utils'

type Server = 'food' | 'dineout' | 'instamart'

export default function McpPage() {
  const status = useApi<any>('/mcp/status')
  const [server, setServer] = useState<Server>('food')
  const tools = useApi<any>(`/mcp/tools?server=${server}`)
  const log = useApi<any[]>('/ops/mcp-log?limit=60')
  const s = status.data
  const live = s?.mode === 'live'
  const addresses = useApi<any>(live && s?.connected ? '/mcp/addresses' : null)

  const pickAddress = async (id: string) => {
    try {
      await api('/mcp/address', { method: 'POST', json: { id } })
      toast.success('Searches and prices now use this address')
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  const signOut = async () => {
    try {
      await api('/mcp/oauth/signout', { method: 'POST' })
      toast.success('Signed out of Swiggy')
      invalidate()
    } catch (e) {
      toast.error((e as Error).message)
    }
  }

  return (
    <>
      <PageHead
        title='Swiggy MCP'
        sub='Every suggestion, menu lookup and cart goes through Swiggy’s Food MCP tools. In simulated mode a local server mirrors the same tool names and shapes.'
      />
      <div className='grid grid-cols-1 gap-5 lg:grid-cols-[340px_1fr]'>
        <Card title='Connection'>
          {!s ? (
            <LoadingBlock rows={1} />
          ) : (
            <div className='space-y-3 text-sm'>
              <p className='flex items-center gap-2'>
                {s.connected ? <CheckCircle2 className='text-success size-4' /> : <XCircle className='text-destructive size-4' />}
                <b>{live ? (s.connected ? 'Connected to Swiggy' : 'Not connected') : 'Simulated MCP server'}</b>
              </p>
              <p className='text-muted-foreground'>
                {live
                  ? 'Live mode: your Swiggy account, signed in with OAuth 2.1 and PKCE. The app searches, reads menus and prices a cart, then empties it. It never places orders or pays: those tools are blocked.'
                  : 'Simulated mode: no Swiggy account needed. Set SWIGGY_MCP_MODE=live on the backend to use the real servers.'}
              </p>
              {live && s.connected && (
                <div className='space-y-1.5'>
                  <label htmlFor='mcp-address' className='flex items-center gap-1.5 font-semibold'>
                    <MapPin className='size-4' /> Deliver to (your hostel gate)
                  </label>
                  {addresses.error ? (
                    <ErrorBlock message={addresses.error.message} onRetry={addresses.reload} />
                  ) : !addresses.data ? (
                    <LoadingBlock rows={1} />
                  ) : (
                    <>
                      <select
                        id='mcp-address'
                        className='bg-background h-10 w-full rounded-lg border px-2 text-sm'
                        value={addresses.data.selected ?? ''}
                        onChange={e => pickAddress(e.target.value)}
                      >
                        {addresses.data.addresses.map((a: any) => (
                          <option key={a.id} value={a.id}>
                            {a.label}
                            {a.category && a.category !== a.label ? ` (${a.category})` : ''}
                          </option>
                        ))}
                      </select>
                      <p className='text-muted-foreground text-xs'>Restaurants, menus and prices are for this address. The list shows your saved Swiggy address tags; street addresses stay out of the app.</p>
                    </>
                  )}
                </div>
              )}
              {live && s.expires_at && <p className='text-muted-foreground text-xs'>Token expires {dayTime(s.expires_at)}</p>}
              {live && (
                <p className={cn('rounded-lg px-2.5 py-2 text-xs', s.cooldown_s > 0 ? 'bg-warning/12' : 'bg-muted')}>
                  {s.cooldown_s > 0
                    ? `Swiggy rate-limited us. Calls are paused for ${Math.ceil(s.cooldown_s / 60)} more min; screens use saved results (${s.saved_results}) or sample data meanwhile.`
                    : `Calling Swiggy normally. ${s.saved_results} results saved; each is reused for 6 hours.`}
                </p>
              )}
              {live &&
                (s.connected ? (
                  <Button variant='outline' onClick={signOut}>
                    Sign out
                  </Button>
                ) : (
                  <Button variant='brand' render={<a href='/api/mcp/oauth/start' />}>
                    <PlugZap /> Connect Swiggy account
                  </Button>
                ))}
            </div>
          )}
        </Card>

        <Card
          title='Tools'
          action={
            <Tabs value={server} onValueChange={v => setServer(v as Server)}>
              <TabsList>
                <TabsTrigger value='food'>Food</TabsTrigger>
                <TabsTrigger value='dineout'>Dineout</TabsTrigger>
                <TabsTrigger value='instamart'>Instamart</TabsTrigger>
              </TabsList>
            </Tabs>
          }
        >
          {tools.error ? (
            <ErrorBlock message={tools.error.message} onRetry={tools.reload} />
          ) : !tools.data ? (
            <LoadingBlock rows={2} />
          ) : (
            <ul className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
              {(tools.data.tools ?? tools.data).map((t: any) => (
                <li key={t.name} className='rounded-xl border p-3'>
                  <p className='font-mono text-xs font-semibold'>{t.name}</p>
                  <p className='text-muted-foreground mt-0.5 text-xs'>{t.description}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className='mt-5' title='Recent tool calls' sub='Logged without student location. Newest first.' action={<Button size='sm' variant='ghost' onClick={log.reload}>Refresh</Button>}>
        {log.error ? (
          <ErrorBlock message={log.error.message} onRetry={log.reload} />
        ) : !log.data ? (
          <LoadingBlock rows={2} />
        ) : log.data.length === 0 ? (
          <p className='text-muted-foreground text-sm'>No calls yet. Pick Meal Leave replacements or search food in the student app.</p>
        ) : (
          <div className='overflow-x-auto'>
            <table className='w-full min-w-[640px] text-xs'>
              <thead>
                <tr className='text-muted-foreground border-b'>
                  <th className='py-2 text-left font-semibold'>Time</th>
                  <th className='py-2 text-left font-semibold'>Server</th>
                  <th className='py-2 text-left font-semibold'>Tool</th>
                  <th className='py-2 text-left font-semibold'>Arguments</th>
                  <th className='py-2 text-left font-semibold'>Result</th>
                  <th className='py-2 text-right font-semibold'>ms</th>
                </tr>
              </thead>
              <tbody>
                {log.data.map(c => (
                  <tr key={c.id} className='border-b last:border-0'>
                    <td className='py-1.5 whitespace-nowrap'>{dayTime(c.at)}</td>
                    <td className='py-1.5'>{c.server}</td>
                    <td className='py-1.5 font-mono'>{c.tool}</td>
                    <td className='text-muted-foreground max-w-xs truncate py-1.5 font-mono'>{JSON.stringify(c.args)}</td>
                    <td className={cn('py-1.5', !c.ok && 'text-destructive')}>{c.summary}</td>
                    <td className='tabular py-1.5 text-right'>{c.ms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
