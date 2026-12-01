const tasksRepository = require('../repositories/tasksRepository');
const projectsRepository = require('../repositories/projectsRepository');
const AppError = require('../utils/AppError');
const { z } = require('zod');

const STATUS = ['todo', 'in_progress', 'done'];
const PRIORITY = ['urgent', 'high', 'medium', 'low', 'none'];
const DATE_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Criação: todo campo é opcional (o título cai pra description e depois pro default),
// mas quando vier, tem que ser válido.
const createTaskSchema = z.object({
    title: z.string().trim().min(1, 'Título não pode ser vazio').optional(),
    description: z.string().trim().optional().nullable(),
    status: z.enum(STATUS).optional(),
    priority: z.enum(PRIORITY).optional(),
    label: z.string().trim().min(1).optional(),
    dueDate: z.string().regex(DATE_ISO, 'Data deve estar em YYYY-MM-DD').optional().nullable(),
});

// Atualização: ausente = não mexe; null = limpa o campo.
// Essa distinção é o que o COALESCE antigo não conseguia expressar — com ele,
// mandar null significava "mantém o valor atual", então era impossível remover
// um prazo ou apagar uma descrição.
const updateTaskSchema = z.object({
    title: z.string().trim().min(1, 'Título não pode ser vazio').optional(),
    description: z.string().trim().nullable().optional(),
    status: z.enum(STATUS).optional(),
    priority: z.enum(PRIORITY).optional(),
    label: z.string().trim().min(1).optional(),
    dueDate: z.string().regex(DATE_ISO, 'Data deve estar em YYYY-MM-DD').nullable().optional(),
});

// Zod lança ZodError, que o errorMiddleware não conhece e viraria 500.
// Traduz pra AppError 400 com a mensagem do primeiro campo inválido.
function parseOrThrow(schema, data) {
    const result = schema.safeParse(data ?? {});
    if (!result.success) {
        const issue = result.error.issues[0];
        const campo = issue.path.join('.') || 'corpo';
        throw new AppError(`Campo inválido '${campo}': ${issue.message}`, 400);
    }
    return result.data;
}

// DTO Mapper (Isolamento de Dados Sênior)
const mapToTaskDTO = (task) => ({
    id: task.id,
    title: task.title || task.description || 'Sem título',
    description: task.description,
    status: task.status,
    priority: task.priority || 'none',
    label: task.label || 'feature',
    dueDate: task.due_date ? task.due_date.toISOString().split('T')[0] : null,
    projectId: task.project_id,
    createdAt: task.created_at
});

const tasksService = {
    async createTask(projectId, data, userId) {
        const input = parseOrThrow(createTaskSchema, data);

        // Se vier title mas não description, ou vice-versa, garantir consistência
        const title = input.title || input.description || 'Sem título';
        const description = input.description || null;
        const status = input.status || 'todo';
        const priority = input.priority || 'none';
        const label = input.label || 'feature';
        const dueDate = input.dueDate || null;

        // 🛡️ Domain Ownership: Validar antes de agir
        const project = await projectsRepository.findByIdAndOwner(projectId, userId);
        if (!project) {
            throw new AppError('Projeto não encontrado ou acesso negado', 404);
        }

        const task = await tasksRepository.create(title, description, status, projectId, priority, label, dueDate);
        return mapToTaskDTO(task);
    },

    async listTasks(projectId, userId) {
        // 🛡️ Domain Ownership: Validar antes de listar
        const project = await projectsRepository.findByIdAndOwner(projectId, userId);
        if (!project) {
            throw new AppError('Projeto não encontrado', 404);
        }

        const tasks = await tasksRepository.findByProject(projectId);
        return tasks.map(mapToTaskDTO);
    },

    async updateTask(taskId, data, userId) {
        // safeParse devolve só as chaves que vieram no corpo, então o repository
        // monta o SET apenas com elas. Antes isso era `data.title.trim()`, que
        // estourava TypeError (500) quando o cliente mandava "title": null.
        const fields = parseOrThrow(updateTaskSchema, data);

        if (Object.keys(fields).length === 0) {
            throw new AppError('Nenhum campo para atualizar', 400);
        }

        const updated = await tasksRepository.update(taskId, fields, userId);
        if (!updated) {
            throw new AppError('Tarefa não encontrada ou acesso negado', 404);
        }
        return mapToTaskDTO(updated);
    },

    async deleteTask(taskId, userId) {
        const success = await tasksRepository.delete(taskId, userId);
        if (!success) {
            throw new AppError('Tarefa não encontrada ou acesso negado', 404);
        }
        return true;
    },

    async listTasksByTaskId(taskId, userId) {
        // Busca simples para obter metadados (como projectId)
        // O repository de tarefas deve suportar findById
        const task = await tasksRepository.findById(taskId);
        if (!task) throw new AppError('Tarefa não encontrada', 404);
        return mapToTaskDTO(task);
    }
};

module.exports = tasksService;
