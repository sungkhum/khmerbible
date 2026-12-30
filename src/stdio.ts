import {serveStdio} from '@modelcontextprotocol/server/stdio'
import {server} from './mcp.js'
serveStdio(()=>server())
