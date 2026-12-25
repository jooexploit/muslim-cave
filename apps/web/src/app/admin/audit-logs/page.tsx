'use client';

import React, { useState, useEffect } from 'react';
import { adminGetAuditLogs } from '@/services/admin-api';
import { AdminAuditLog } from '@muslim-cave/types';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadLogs(page);
  }, [page]);

  const loadLogs = async (pageNum = 1) => {
    setIsLoading(true);
    setError(null);
    const res = await adminGetAuditLogs(pageNum, 50);
    if (res.error) {
      setError(res.error);
    } else if (res.data) {
      setLogs(res.data.items);
      setTotal(res.data.total);
    }
    setIsLoading(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Security & Administrative Audit Logs
          </h1>
          <p className="text-xs text-white/50 mt-1">
            Immutable log of all administrative actions, catalog changes, and authentication events.
          </p>
        </div>
        <button
          onClick={() => loadLogs(page)}
          disabled={isLoading}
          className="px-3 py-1.5 text-xs bg-white/5 hover:bg-white/10 rounded border border-white/10 text-white/80 transition-colors"
        >
          Refresh Logs
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-950/40 border border-red-800/60 rounded text-red-200 text-xs">
          {error}
        </div>
      )}

      <div className="bg-neutral-950 border border-white/10 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/5 border-b border-white/10 text-white/60 font-mono uppercase text-[10px]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target Entity</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono text-[11px]">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-white/40 font-sans">
                    Loading audit trail...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-white/40 font-sans">
                    No audit records logged yet.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3 text-white/50 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          log.action.includes('LOGIN') || log.action.includes('PUBLISH')
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                            : log.action.includes('DELETE') || log.action.includes('FAILED')
                            ? 'bg-red-950/60 text-red-300 border border-red-800/40'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-white/80">
                      {log.entityType} {log.entityId ? `(#${log.entityId.slice(-6)})` : ''}
                    </td>
                    <td className="px-4 py-3 text-white/60 max-w-[300px] truncate">
                      {log.details ? JSON.stringify(log.details) : '—'}
                    </td>
                    <td className="px-4 py-3 text-white/40">
                      {log.ipAddress || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
