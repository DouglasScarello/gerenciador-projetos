-- Migration 004: restringe status e priority no banco.
--
-- Motivo: as colunas eram VARCHAR livre e a validação de enum existia só num
-- schema zod que nunca era chamado. Qualquer string de até 20 caracteres
-- entrava — e tarefa com status desconhecido some do Kanban, porque não cai
-- em nenhuma coluna do board.
--
-- Validar na aplicação não basta: um script de carga, um psql direto ou um
-- segundo serviço escrevendo na mesma tabela não passam pelo service.

-- Normaliza o que já estiver fora do domínio antes de criar a restrição,
-- senão o ALTER falha em banco com dado sujo.
UPDATE tasks SET status   = 'todo' WHERE status   NOT IN ('todo', 'in_progress', 'done');
UPDATE tasks SET priority = 'none' WHERE priority NOT IN ('urgent', 'high', 'medium', 'low', 'none');

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_status_valido;
ALTER TABLE tasks ADD  CONSTRAINT tasks_status_valido
  CHECK (status IN ('todo', 'in_progress', 'done'));

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_priority_valido;
ALTER TABLE tasks ADD  CONSTRAINT tasks_priority_valido
  CHECK (priority IN ('urgent', 'high', 'medium', 'low', 'none'));
