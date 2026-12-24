import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useGetCurrentWeather, useGetPm25 } from '../api/gen';

export function DashboardPage() {
  const w = useGetCurrentWeather().data?.data;
  const a = useGetPm25().data?.data;
  return (
    <div className="grid gap-4 p-6 sm:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Bangkok now</CardTitle><CardDescription>{w?.condition}</CardDescription></CardHeader>
        <CardContent data-testid="weather">{w ? `${w.tempC} C, humidity ${w.humidity}%, wind ${w.windKph} km/h` : '...'}</CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>PM2.5</CardTitle><CardDescription>{a && <Badge>{a.level}</Badge>}</CardDescription></CardHeader>
        <CardContent data-testid="pm25">{a ? `${a.pm25} ug/m3 (AQI ${a.aqi})` : '...'}</CardContent>
      </Card>
    </div>
  );
}
