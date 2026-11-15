import { onSchedule } from "firebase-functions/v2/scheduler";
import { DEFAULT_REGION } from "../shared/constants";
import { TrashController } from "./controllers/trash.controller";
import { TrashRepository } from "./repositories/trash.repository";
import { TrashService } from "./services/trash.service";

const trashController = new TrashController(new TrashService(new TrashRepository()));

// "Excluir" no site só marca deletedAt; esta rotina apaga de vez o que venceu o prazo da lixeira.
export const purgeTrash = onSchedule(
    {
        schedule: "every day 03:00",
        timeZone: "America/Sao_Paulo",
        region: DEFAULT_REGION,
        memory: "256MiB",
        cpu: 1,
        concurrency: 1,
        minInstances: 0,
        maxInstances: 1,
        timeoutSeconds: 300,
    },
    () => trashController.purgeTrash()
);
