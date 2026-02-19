import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import TahoeConditions from "@/pages/tahoe-conditions";

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <TahoeConditions />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
