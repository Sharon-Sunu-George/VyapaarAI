"use client";

import { useState } from "react";
import { DashboardSections } from "@/components/DashboardSections";
import { OrderWorkflow } from "@/components/OrderWorkflow";

export default function HomePage() {
  const [refreshKey, setRefreshKey] = useState(0);

  return (
    <main>
      <h1>VyapaarAI</h1>
      <OrderWorkflow onConfirmed={() => setRefreshKey((key) => key + 1)} />
      <DashboardSections refreshKey={refreshKey} />
    </main>
  );
}
