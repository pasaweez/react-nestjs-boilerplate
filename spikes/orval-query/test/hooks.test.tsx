import { describe, expect, it } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor, act } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useGetArea, useCreateArea } from '../gen/tags/endpoints/areas/areas';
import { useListStations } from '../gen/tags/endpoints/stations/stations';
import { auth, sample } from '../web/Areas';

const wrapper = () => { const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } }); return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>; };

describe('generated hooks against the Nest server', () => {
  it('GET /public/stations via useListStations', async () => {
    const { result } = renderHook(() => useListStations({ district: 'Bang Na', minPm25: 20, page: 1 }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());
    const r = result.current.data!;
    expect(r.status).toBe(200);
    if (r.status === 200) { expect(r.data.items.length).toBeGreaterThan(0); expect(r.data.echo.minPm25Type).toBe('number'); console.log('stations total', r.data.total); }
  });
  it('POST /areas via useCreateArea, then GET /areas/:id', async () => {
    const w = wrapper();
    const { result } = renderHook(() => useCreateArea(auth), { wrapper: w });
    let created: any;
    await act(async () => { created = await result.current.mutateAsync({ data: sample }); });
    expect(created.status).toBe(201);
    const id = created.data.id;
    const g = renderHook(() => useGetArea(id, auth), { wrapper: w });
    await waitFor(() => expect(g.result.current.data).toBeDefined());
    expect(g.result.current.data!.status).toBe(200);
    expect((g.result.current.data!.data as any).name).toBe('Bang Na home');
  });
  it('POST without auth: 401 is returned, not thrown', async () => {
    const { result } = renderHook(() => useCreateArea(), { wrapper: wrapper() });
    let r: any; await act(async () => { r = await result.current.mutateAsync({ data: sample }); });
    console.log('401 case: isError=%s status=%s', result.current.isError, r.status);
    expect(r.status).toBe(401);
  });
  it('POST invalid body: 400 returned', async () => {
    const { result } = renderHook(() => useCreateArea(auth), { wrapper: wrapper() });
    let r: any; await act(async () => { r = await result.current.mutateAsync({ data: { ...sample, radiusKm: 5000 } }); });
    console.log('400 case: isError=%s status=%s', result.current.isError, r.status);
    expect(r.status).toBe(400);
  });
});
