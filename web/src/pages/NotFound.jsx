import { Link } from 'react-router';
import { Compass } from 'lucide-react';
import { Card, EmptyState } from '../components/ui';

export default function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="That page doesn't exist or was moved."
        action={
          <Link to="/" className="text-sm font-medium text-emerald-700 hover:underline">
            Back to the dashboard
          </Link>
        }
      />
    </Card>
  );
}
