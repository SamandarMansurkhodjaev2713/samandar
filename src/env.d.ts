/** Номера счётчиков: приходят при сборке из переменных окружения, пустая строка значит «не подключён». */
interface ImportMetaEnv {
  readonly METRIKA_ID: string;
  readonly GA_ID: string;
  readonly CF_BEACON: string;
}
