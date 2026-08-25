/**
 * Couche d'accè·¶s à Firestore pour l'application Archi Point Platform
 * 
 * Ce module exporte tous les services CRUD pour les entité·¶s métier.
 * Les fonctions sont typé·¶es et utilisent le SDK Firebase v9+ (tree-shakable).
 * 
 * Utilisation :
 * ```ts
 * import { employees, projects, presences } from '@/data/firestore';
 * 
 * const allEmployees = await employees.getAll();
 * const newProject = await projects.create({ name: 'Chantier A', ... });
 * ```
 */

export * from './services';
