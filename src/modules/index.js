// Registro de módulos del sistema. Para añadir uno (o montarlos en un ERP),
// cada módulo exporta un "manifiesto" con la misma forma (ver docs/MODULOS.md).
import { workloadModule } from './workload'
import { timetrackModule } from './timetrack'

export const MODULES = [workloadModule, timetrackModule]
