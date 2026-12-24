import { createFileRoute } from '@tanstack/react-router';
import { Quakes } from '@/pages/Quakes';
export const Route = createFileRoute('/quakes')({ component: Quakes });
