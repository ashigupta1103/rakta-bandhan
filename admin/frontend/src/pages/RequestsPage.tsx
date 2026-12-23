/**
 * RequestsPage — Live blood requests with real-time status updates.
 */

import { useState } from 'react';
import { useRequests, useAdminActions } from '../hooks/useFirebaseData';
import { Droplets, Clock, AlertTriangle, Trash2, CheckCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/table';
import { cn } from '@/lib/utils';

const STATUS_FILTER_OPTIONS = ['all', 'open', 'matched', 'fulfilled', 'expired', 'cancelled'];

const URGENCY_VARIANT: Record<string, 'destructive' | 'warning' | 'info'> = {
  critical: 'destructive',
  urgent: 'warning',
  normal: 'info',
};

const STATUS_VARIANT: Record<string, 'info' | 'warning' | 'success' | 'secondary' | 'destructive'> = {
  open: 'info',
  matched: 'warning',
  fulfilled: 'success',
  expired: 'secondary',
  cancelled: 'destructive',
};

function UrgencyIcon({ urgency }: { urgency: string }) {
  if (urgency === 'critical') return <AlertTriangle className="w-3.5 h-3.5" />;
  if (urgency === 'urgent') return <Clock className="w-3.5 h-3.5" />;
  return <Droplets className="w-3.5 h-3.5" />;
}

function timeAgo(ts: { toDate: () => Date } | undefined): string {
  if (!ts) return '—';
  const diff = Date.now() - ts.toDate().getTime();
  const m = Math.floor(diff / 60000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export default function RequestsPage() {
  const [statusFilter, setStatusFilter] = useState('all');
  const { requests, loading, loadingMore, hasMore, loadMore, total, error } = useRequests(statusFilter);
  const { deleteRequest, confirmDonation } = useAdminActions();

  const openCount = requests.filter((r) => r.status === 'open').length;
  const criticalCount = requests.filter((r) => r.urgency === 'critical' && r.status === 'open').length;

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold">Blood Requests</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {loading ? '…' : `${total ?? '…'} matching · ${requests.length} loaded · ${openCount} open and ${criticalCount} critical on this page`}
          </p>
        </div>

        <div className="flex gap-1.5 flex-wrap">
          {STATUS_FILTER_OPTIONS.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={statusFilter === s ? 'default' : 'secondary'}
              className="capitalize rounded-full"
              onClick={() => setStatusFilter(s)}
            >
              {s}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        <span className="text-xs text-muted-foreground">Auto-updating in real-time via Firestore</span>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Blood Group</TableHead>
                <TableHead>Urgency</TableHead>
                <TableHead>Units</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading
                ? [...Array(10)].map((_, i) => (
                    <TableRow key={i}>
                      <TableCell colSpan={8}>
                        <div className="h-6 bg-muted rounded animate-pulse" />
                      </TableCell>
                    </TableRow>
                  ))
                : requests.map((req) => (
                    <TableRow key={req.id}>
                      <TableCell>
                        <span className="text-sm font-bold text-primary">{req.blood_group}</span>
                      </TableCell>
                      <TableCell>
                        <Badge variant={URGENCY_VARIANT[req.urgency] || 'secondary'} className={cn('capitalize')}>
                          <UrgencyIcon urgency={req.urgency} />
                          {req.urgency}
                        </Badge>
                      </TableCell>
                      <TableCell>{req.units_needed}</TableCell>
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[req.status] || 'secondary'} className="capitalize">
                          {req.status}
                        </Badge>
                        {req.auto_completed && (
                          <p className="text-xs text-amber-600 mt-1" title="Closed automatically after 48 h with one confirmation; check it">
                            auto · {req.auto_completed === 'donor_only' ? 'donor confirmed' : 'requester confirmed'}
                          </p>
                        )}
                        {req.cancel_reason && <p className="text-xs text-muted-foreground mt-1">{req.cancel_reason}</p>}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground font-mono">{req.requester_uid?.slice(0, 8)}…</span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">{timeAgo(req.created_at)}</span>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs text-muted-foreground">{timeAgo(req.expires_at)}</span>
                      </TableCell>
                      <TableCell>
                        {req.status === 'matched' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-emerald-600"
                            title="Confirm the donation happened (for example on a hospital's word)"
                            onClick={() => {
                              if (
                                confirm(
                                  'Confirm this donation? The request closes as fulfilled, the donor starts their 90-day rest period and the donation is recorded.'
                                )
                              )
                                confirmDonation(req.id);
                            }}
                          >
                            <CheckCircle className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600"
                          title="Delete outright — for spam, duplicates or test postings"
                          onClick={() => {
                            if (confirm('Delete this request? This cannot be undone.')) deleteRequest(req.id);
                          }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
              }
              {!loading && requests.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-12 text-muted-foreground text-sm">
                    No requests found for this filter.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {hasMore && <Button disabled={loadingMore} onClick={loadMore}>{loadingMore ? 'Loading…' : 'Load more'}</Button>}
    </div>
  );
}
