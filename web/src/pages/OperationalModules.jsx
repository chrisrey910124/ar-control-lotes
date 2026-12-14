import React from 'react';
import FinanceCashModule from './FinanceCashModule';
import ProjectsUrbanizationModule from './ProjectsUrbanizationModule';
import ContractsAiReportsModule from './ContractsAiReportsModule';
import BlueprintsModule from './BlueprintsModule';

export function OperationalModuleView(props) {
  const { viewId } = props;

  if (viewId === 'blueprints') {
    return <BlueprintsModule {...props} />;
  }

  if (['quotations', 'reservations', 'sales', 'financing', 'cash_register', 'finance', 'commissions'].includes(viewId)) {
    return <FinanceCashModule {...props} />;
  }

  if (['projects', 'expenses', 'urbanization'].includes(viewId)) {
    return <ProjectsUrbanizationModule {...props} />;
  }

  return <ContractsAiReportsModule {...props} />;
}

export default OperationalModuleView;
